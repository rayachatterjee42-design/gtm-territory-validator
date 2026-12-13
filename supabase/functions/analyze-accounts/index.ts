
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const responseSchema = {
  type: "object",
  additionalProperties: false,
  required: ["results"],
  properties: {
    results: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: [
          "account_index",
          "recommendation",
          "recommended_gtm_segment",
          "recommended_gtm_group",
          "public_sector",
          "confidence",
          "rationale",
          "checks",
        ],
        properties: {
          account_index: { type: "integer" },
          recommendation: {
            type: "string",
            enum: ["approve", "reject", "manual_review"],
          },
          recommended_gtm_segment: { type: "string" },
          recommended_gtm_group: { type: "string" },
          public_sector: { type: "boolean" },
          confidence: {
            type: "string",
            enum: ["high", "medium", "low"],
          },
          rationale: { type: "string" },
          checks: {
            type: "array",
            items: { type: "string" },
          },
        },
      },
    },
  },
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "POST method required" }, 405);
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const openaiKey = Deno.env.get("OPENAI_API_KEY");
    const model = Deno.env.get("OPENAI_MODEL") || "gpt-4o-mini";

    if (!supabaseUrl || !supabaseAnonKey || !openaiKey) {
      return jsonResponse({
        error: "Required server configuration is missing.",
      }, 500);
    }

    const authorization = req.headers.get("Authorization");

    if (!authorization) {
      return jsonResponse({ error: "Authorization required." }, 401);
    }

    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: {
        headers: { Authorization: authorization },
      },
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return jsonResponse({ error: "Invalid user session." }, 401);
    }

    const body = await req.json();
    const accounts = body?.accounts;

    if (!Array.isArray(accounts) || accounts.length === 0) {
      return jsonResponse({
        error: "Provide a non-empty accounts array.",
      }, 400);
    }

    if (accounts.length > 100) {
      return jsonResponse({
        error: "Maximum 100 accounts per analysis request.",
      }, 400);
    }

    if (
      accounts.some(
        (account: unknown) =>
          !account ||
          typeof account !== "object" ||
          Array.isArray(account),
      )
    ) {
      return jsonResponse({
        error: "Every account must be a valid object.",
      }, 400);
    }

    const accountData = accounts.map((account: Record<string, unknown>, index: number) => ({
      account_index: index,
      account,
    }));

    const instructions = `
You are the GTM Account Intelligence Engine.

Analyse every submitted account independently.

BUSINESS RULES:

1. Determine the appropriate account segment using the account's
   OWN COUNTRY. Never apply another country's benchmarks.

2. Enterprise generally requires more than 1,000 employees
   AND annual revenue of at least 1 billion in the relevant
   local currency or equivalent, considering country context.

3. Mid-Market generally has fewer than 1,000 employees and
   revenue in the millions.

4. SMB generally has a smaller employee count and lower revenue.

5. Treat these as starting benchmarks, not inflexible rules.
   Consider country economic differences and available evidence.

6. Compare the account's existing GTM segment, territory,
   country and current GTM group against its recommended
   classification and group.

7. Consider public-sector classification. Government bodies,
   public institutions and government-owned entities should
   be identified appropriately.

8. Do not invent missing employee counts, revenue, country data,
   territories or business facts.

9. If critical information is missing, contradictory or
   insufficiently reliable, recommend manual_review.

10. Recommend approve when the existing assignment is
    consistent with the evidence and business rules.

11. Recommend reject when the existing assignment is clearly
    inconsistent with the evidence and a different assignment
    is justified.

12. AI recommendations are NOT final human decisions.
    Never approve, reject, move, or modify an account.

13. Preserve the distinction between an AI recommendation
    and a human approval decision.

Return one result for every submitted account.
account_index must match the submitted zero-based index.

For recommended_gtm_group, use the appropriate group based
on country, territory and GTM segment. Do not invent group names.
If the correct group cannot be established, return an empty string
and recommend manual_review.

Provide concise, evidence-based rationales and checks.
`;

    const openaiResponse = await fetch(
      "https://api.openai.com/v1/responses",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${openaiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          instructions,
          input: JSON.stringify(accountData),
          text: {
            format: {
              type: "json_schema",
              name: "gtm_account_analysis",
              strict: true,
              schema: responseSchema,
            },
          },
        }),
        signal: AbortSignal.timeout(120000),
      },
    );

    if (!openaiResponse.ok) {
      const errorText = await openaiResponse.text();
      console.error("OpenAI API error:", errorText);

      return jsonResponse({
        error: "AI analysis service failed.",
        details: errorText.slice(0, 1000),
      }, 502);
    }

    const aiResponse = await openaiResponse.json();

    const outputText = aiResponse.output
      ?.flatMap((item: any) => item.content || [])
      .find((item: any) => item.type === "output_text")
      ?.text;

    if (!outputText) {
      return jsonResponse({
        error: "AI returned no analysis. Please retry.",
      }, 502);
    }

    const analysis = JSON.parse(outputText);
    const results = analysis.results;

    if (
      !Array.isArray(results) ||
      results.length !== accounts.length
    ) {
      return jsonResponse({
        error: "AI returned an incomplete account analysis.",
      }, 502);
    }

    const validatedResults = results.map(
      (result: any, index: number) => {
        if (
          result.account_index !== index ||
          !["approve", "reject", "manual_review"].includes(
            result.recommendation,
          )
        ) {
          throw new Error("Invalid AI analysis result.");
        }

        return {
          ...result,
          account_id:
            accounts[index].id ??
            accounts[index].account_id ??
            null,
          account_name:
            accounts[index].account_name ??
            accounts[index].name ??
            accounts[index].company_name ??
            "Unnamed account",
          account: accounts[index],
          ai_recommendation: result.recommendation,
          human_decision: "pending",
        };
      },
    );

    const summary = {
      total: validatedResults.length,
      recommend_approval: validatedResults.filter(
        (r: any) => r.recommendation === "approve",
      ).length,
      recommend_rejection: validatedResults.filter(
        (r: any) => r.recommendation === "reject",
      ).length,
      manual_review: validatedResults.filter(
        (r: any) => r.recommendation === "manual_review",
      ).length,
      human_approved: 0,
      human_rejected: 0,
      human_pending: validatedResults.length,
    };

    return jsonResponse({
      success: true,
      user_id: user.id,
      model,
      summary,
      results: validatedResults,
      message: "Account analysis completed. Human decisions remain pending.",
    });

  } catch (error) {
    console.error("Account analysis error:", error);

    return jsonResponse({
      error: error instanceof Error
        ? error.message
        : "Unexpected server error.",
    }, 500);
  }
});
