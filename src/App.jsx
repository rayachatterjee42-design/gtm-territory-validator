
import React, {
  useEffect,
  useMemo,
  useState,
  useCallback,
  useRef,
} from "react";
import { supabase } from "./supabaseclient.js";
import "./index.css";
import { Canvas, useFrame } from "@react-three/fiber";

const emptyAccount = {
  account_name: "",
  parent_account: "",
  country: "",
  territory: "",
  employee_count: "",
  annual_revenue: "",
  gtm_account_segment: "",
  current_gtm_group: "",
  recommended_gtm_group: "",
  gtm_group_owner: "",
  account_type: "Direct",
};

const navigation = [
  ["overview", "◈", "Overview"],
  ["accounts", "▦", "Account Directory"],
  ["approvals", "✓", "Approvals"],
  ["hierarchy", "⌘", "Hierarchy"],
];

const numberFormat = value =>
  value == null || value === ""
    ? "—"
    : Number(value).toLocaleString();

function getInsights(accounts) {
  const pending = accounts.filter(
    a => !["approved", "rejected"].includes(
      a.human_decision || a.approval_status || "pending"
    )
  );

  const mismatched = accounts.filter(
    a =>
      a.recommended_gtm_group &&
      a.current_gtm_group !== a.recommended_gtm_group
  );

  const analysed = accounts.filter(a => a.ai_recommendation);

  const insights = [];

  if (!accounts.length) {
    insights.push(
      "Your workspace is ready. Import your CRM accounts to begin GTM validation."
    );
  } else {
    insights.push(
      `${accounts.length} accounts are available in your workspace.`
    );
  }

  if (analysed.length) {
    insights.push(
      `${analysed.length} accounts have received AI recommendations.`
    );
  }

  if (pending.length) {
    insights.push(
      `${pending.length} accounts are waiting for human decisions.`
    );
  }

  if (mismatched.length) {
    insights.push(
      `${mismatched.length} accounts have different current and recommended GTM groups.`
    );
  }

  return insights;
}

// CSV PARSER
function parseCSV(text) {
  const lines = text.replace(/^\uFEFF/, "").trim().split(/\r?\n/);
  if (lines.length < 2) return [];

  const parseLine = line => {
    const result = [];
    let current = "";
    let quoted = false;

    for (let i = 0; i < line.length; i++) {
      const char = line[i];

      if (char === '"' && line[i + 1] === '"' && quoted) {
        current += '"';
        i++;
      } else if (char === '"') {
        quoted = !quoted;
      } else if (char === "," && !quoted) {
        result.push(current.trim());
        current = "";
      } else {
        current += char;
      }
    }

    result.push(current.trim());
    return result;
  };

  const aliases = {
    name: "account_name",
    account: "account_name",
    parent: "parent_account",
    employee: "employee_count",
    employees: "employee_count",
    revenue: "annual_revenue",
    segment: "gtm_account_segment",
    account_segment: "gtm_account_segment",
    current_group: "current_gtm_group",
    recommended_group: "recommended_gtm_group",
    owner: "gtm_group_owner",
    account_country: "country",
  };

  const headers = parseLine(lines[0]).map(header => {
    const normalized = header
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, "");

    return aliases[normalized] || normalized;
  });

  return lines.slice(1).filter(Boolean).map(line => {
    const values = parseLine(line);
    const row = {};

    headers.forEach((header, index) => {
      row[header] = values[index] ?? "";
    });

    return {
      ...emptyAccount,
      ...row,
      employee_count:
        row.employee_count === "" ? null : row.employee_count,
      account_name: row.account_name || "",
    };
  }).filter(row => row.account_name);
}

function ChartSection({ accounts = [], groups = [] }) {
  const getValue = (account, fields) => {
    for (const field of fields) {
      const value = account?.[field];
      if (value !== undefined && value !== null && String(value).trim() !== "") {
        return String(value).trim();
      }
    }
    return "Unclassified";
  };

  const countBy = (items, fields) => {
    const counts = {};
    items.forEach((item) => {
      const value = getValue(item, fields);
      counts[value] = (counts[value] || 0) + 1;
    });
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
  };

  
  const normalizeAIRecommendation = (account) => {
    const value = String(
      account.ai_recommendation || account.ai_recommendation_status || ""
    ).toLowerCase().trim().replace(/[_-]+/g, " ");

    if (["approve", "approved", "recommend approval"].includes(value)) {
      return "approve";
    }

    if (["reject", "rejected", "recommend rejection"].includes(value)) {
      return "reject";
    }

    return "manual_review";
  };

  const aiCounts = [
    ["Approve", accounts.filter(a => normalizeAIRecommendation(a) === "approve").length],
    ["Reject", accounts.filter(a => normalizeAIRecommendation(a) === "reject").length],
    ["Manual Review", accounts.filter(a => normalizeAIRecommendation(a) === "manual_review").length],
  ];


  const humanCounts = [
    ["Approved", accounts.filter(a => getValue(a, ["human_decision", "approval_status"]).toLowerCase() === "approved").length],
    ["Rejected", accounts.filter(a => getValue(a, ["human_decision", "approval_status"]).toLowerCase() === "rejected").length],
    ["Pending", accounts.filter(a => !["approved", "rejected"].includes(getValue(a, ["human_decision", "approval_status"]).toLowerCase())).length],
  ];

  const charts = [
    {
      title: "AI Recommendation Distribution",
      description: "AI's suggested outcomes",
      data: aiCounts,
      color: "cyan",
    },
    {
      title: "Human Decision Status",
      description: "Final decisions made by reviewers",
      data: humanCounts,
      color: "purple",
    },
    {
      title: "Account Segment Distribution",
      description: "Accounts by business segment",
      data: countBy(accounts, ["account_segment", "gtm_account_segment", "segment"]),
      color: "blue",
    },
    {
      title: "Country Distribution",
      description: "Accounts by country",
      data: countBy(accounts, ["country", "account_country"]),
      color: "green",
    },
    {
      title: "GTM Group Distribution",
      description: "Accounts by assigned GTM group",
      data: countBy(accounts, ["current_gtm_group", "gtm_group", "gtm_group_name", "group_name"]),
      color: "orange",
    },
  ];

  const maxValue = (data) => Math.max(1, ...data.map((item) => item[1]));

  return (
    <section className="analytics-section">
      <div className="analytics-heading">
        <div>
          <span className="section-eyebrow">PERFORMANCE INTELLIGENCE</span>
          <h2>Analytics & Insights</h2>
          <p>Visual overview of AI recommendations and account decisions.</p>
        </div>
        <div className="analytics-total">
          <strong>{accounts.length}</strong>
          <span>Total Accounts</span>
        </div>
      </div>

      <div className="analytics-grid">
        {charts.map((chart) => (
          <div className="analytics-card" key={chart.title}>
            <div className="analytics-card-heading">
              <div>
                <h3>{chart.title}</h3>
                <p>{chart.description}</p>
              </div>
              <span className={`analytics-indicator ${chart.color}`} />
            </div>

            <div className="analytics-bars">
              {chart.data.map(([label, value]) => (
                <div className="analytics-bar-row" key={label}>
                  <div className="analytics-bar-label">
                    <span>{label.replaceAll("_", " ")}</span>
                    <strong>{value}</strong>
                  </div>
                  <div className="analytics-bar-track">
                    <div
                      className={`analytics-bar-fill ${chart.color}`}
                      style={{ width: `${(value / maxValue(chart.data)) * 100}%` }}
                    />
                  </div>
                </div>
              ))}
              {chart.data.length === 0 && (
                <div className="analytics-empty">No account data available yet.</div>
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}



// MAIN APPLICATION
export default function App() {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);

  const [authMode, setAuthMode] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");

  const [accounts, setAccounts] = useState([]);
  const [groups, setGroups] = useState([]);

  const [activeTab, setActiveTab] = useState("overview");
  const [selectedAccount, setSelectedAccount] = useState(null);

  const [showCurator, setShowCurator] = useState(false);
  const [curatorActivity, setCuratorActivity] = useState("idle");

  const wasBusy = useRef(false);
  const completionTimer = useRef(null);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(emptyAccount);
  const [darkMode, setDarkMode] = useState(true);

  // ROBOT ACTIVITY
  useEffect(() => {
    if (busy) {
      clearTimeout(completionTimer.current);
      setCuratorActivity("working");
      wasBusy.current = true;
    } else if (wasBusy.current) {
      wasBusy.current = false;
      setCuratorActivity("complete");

      completionTimer.current = setTimeout(
        () => setCuratorActivity("idle"),
        1800
      );
    } else {
      setCuratorActivity("idle");
    }
  }, [busy]);

  useEffect(() => {
    return () => clearTimeout(completionTimer.current);
  }, []);

  // AUTHENTICATION
  useEffect(() => {
    let mounted = true;

    async function initializeAuth() {
      const { data, error } = await supabase.auth.getSession();

      if (!mounted) return;

      if (error) setError(error.message);

      setSession(data.session);

      if (!data.session) setLoading(false);
    }

    initializeAuth();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;

      setSession(nextSession);

      if (!nextSession) {
        setProfile(null);
        setAccounts([]);
        setGroups([]);
        setSelectedAccount(null);
        setActiveTab("overview");
        setShowCurator(false);
        setLoading(false);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  // LOAD USER WORKSPACE
  const loadDashboard = useCallback(async () => {
    if (!session?.user?.id) return;

    setError("");

    try {
      const userId = session.user.id;

      const [profileResult, accountResult, groupResult] =
        await Promise.all([
          supabase
            .from("profiles")
            .select("*")
            .eq("id", userId)
            .maybeSingle(),

          supabase
            .from("accounts")
            .select("*")
            .eq("user_id", userId)
            .order("created_at", { ascending: false }),

          supabase
            .from("gtm_groups")
            .select("*")
            .order("name"),
        ]);

      if (profileResult.error) throw profileResult.error;
      if (accountResult.error) throw accountResult.error;
      if (groupResult.error) throw groupResult.error;

      setProfile(profileResult.data || null);
      setAccounts(accountResult.data || []);
      setGroups(groupResult.data || []);

    } catch (err) {
      setError(err.message || "Unable to load your workspace.");
    } finally {
      setLoading(false);
    }
  }, [session]);

  useEffect(() => {
    if (session?.user?.id) loadDashboard();
  }, [session, loadDashboard]);

  // SIGN IN / SIGN UP
  async function handleAuth(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");

    try {
      if (authMode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { full_name: fullName },
          },
        });

        if (error) throw error;

        setMessage(
          data.session
            ? "Your account has been created successfully."
            : "Account created. Please verify your email before signing in."
        );
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });

        if (error) throw error;
      }
    } catch (err) {
      setError(err.message || "Authentication failed.");
    } finally {
      setBusy(false);
    }
  }

  // LOGOUT
  async function logout() {
    const { error } = await supabase.auth.signOut();
    if (error) setError(error.message);
  }

  // ADD ACCOUNT
  async function saveAccount(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");

    try {
      const userId = session?.user?.id;
      if (!userId) throw new Error("Please sign in again.");

      const payload = {
        ...form,
        account_name: form.account_name.trim(),
        employee_count:
          form.employee_count === "" ? null : Number(form.employee_count),
        user_id: userId,
      };

      const { error } = await supabase
        .from("accounts")
        .insert([payload]);

      if (error) throw error;

      setForm(emptyAccount);
      setShowForm(false);
      setMessage("Account added successfully.");
      await loadDashboard();

    } catch (err) {
      setError(err.message || "Could not save account.");
    } finally {
      setBusy(false);
    }
  }

  // APPROVAL WORKFLOW
  async function decideAccount(account, decision) {
    setBusy(true);
    setError("");
    setMessage("");

    try {
      const userId = session?.user?.id;

      if (!userId) throw new Error("Your session has expired.");

      if (!["approved", "rejected"].includes(decision)) {
        throw new Error("Invalid human decision.");
      }

      if (
        decision === "approved" &&
        !account.recommended_gtm_group
      ) {
        throw new Error("No recommended GTM group is available.");
      }

      const updatedGroup =
        decision === "approved"
          ? account.recommended_gtm_group
          : account.current_gtm_group;

      const { error: accountError } = await supabase
        .from("accounts")
        .update({
          current_gtm_group: updatedGroup,
          approval_status: decision,
          human_decision: decision,
          updated_at: new Date().toISOString(),
        })
        .eq("id", account.id)
        .eq("user_id", userId);

      if (accountError) throw accountError;

      const { error: historyError } = await supabase
        .from("approval_history")
        .insert([{
          account_id: account.id,
          previous_gtm_group: account.current_gtm_group,
          recommended_gtm_group: account.recommended_gtm_group,
          decision,
          decided_by: userId,
          user_id: userId,
        }]);

      if (historyError) {
        setError(
          "The account decision was saved, but approval history could not be recorded: " +
          historyError.message
        );
      } else {
        setMessage(
          decision === "approved"
            ? `${account.account_name} moved to ${updatedGroup}.`
            : `${account.account_name} retained its current group.`
        );
      }

      await loadDashboard();
      return true;

    } catch (err) {
      setError(err.message || "Unable to process this decision.");
      await loadDashboard();
      return false;

    } finally {
      setBusy(false);
    }
  }

  // SAVE REVIEW COMMENTS
  async function saveReviewComments() {
    if (!selectedAccount) return;

    setBusy(true);
    setError("");
    setMessage("");

    try {
      const userId = session?.user?.id;
      if (!userId) throw new Error("Please sign in again.");

      const comments = selectedAccount.human_review_comments || "";

      const { error } = await supabase
        .from("accounts")
        .update({
          human_review_comments: comments || null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", selectedAccount.id)
        .eq("user_id", userId);

      if (error) throw error;

      setAccounts(previous =>
        previous.map(account =>
          account.id === selectedAccount.id
            ? { ...account, human_review_comments: comments }
            : account
        )
      );

      setSelectedAccount(previous => ({
        ...previous,
        human_review_comments: comments,
      }));

      setMessage("Review comments saved successfully.");

    } catch (err) {
      setError(err.message || "Unable to save review comments.");
    } finally {
      setBusy(false);
    }
  }

  async function onDecisionFromReview(decision) {
    if (!selectedAccount) return;

    const success = await decideAccount(selectedAccount, decision);

    if (success) {
      setSelectedAccount(null);
      setActiveTab("accounts");
    }
  }

  // AI ANALYSIS
  const runAIAnalysis = useCallback(async importedAccounts => {
    if (!importedAccounts?.length) return;

    setBusy(true);
    setError("");
    setMessage("AI Curator is analysing your accounts...");

    try {
      const userId = session?.user?.id;
      if (!userId) throw new Error("Your session has expired.");

      const { data, error } = await supabase.functions.invoke(
        "analyze-accounts",
        {
          body: { accounts: importedAccounts },
        }
      );

      if (error) throw error;

      if (!data?.success || !Array.isArray(data.results)) {
        throw new Error(data?.error || "AI analysis failed.");
      }

      if (data.results.length !== importedAccounts.length) {
        throw new Error("AI returned an incomplete account analysis.");
      }

      const updates = data.results.map(result => {
        const account = importedAccounts[result.account_index];

        if (!account?.id) {
          throw new Error("AI returned an invalid account reference.");
        }

        if (
          !["approve", "reject", "manual_review"].includes(
            result.recommendation
          )
        ) {
          throw new Error("AI returned an invalid recommendation.");
        }

        return {
          id: account.id,
          recommended_gtm_group:
            result.recommended_gtm_group || null,
          recommended_gtm_segment:
            result.recommended_gtm_segment || null,
          ai_recommendation: result.recommendation,
          ai_recommendation_status: result.recommendation,
          ai_recommendation_reason: result.rationale || null,
          ai_confidence: result.confidence ?? null,
          public_sector: result.public_sector ?? null,
          ai_analyzed_at: new Date().toISOString(),
          human_decision: "pending",
        };
      });

      for (const update of updates) {
        const { id, ...fields } = update;

        const { error: updateError } = await supabase
          .from("accounts")
          .update(fields)
          .eq("id", id)
          .eq("user_id", userId);

        if (updateError) throw updateError;
      }

      await loadDashboard();

      const summary = data.summary || {};

      setMessage(
        `AI analysis completed: ${summary.recommend_approval ?? 0} recommend approval, ${summary.recommend_rejection ?? 0} recommend rejection, and ${summary.manual_review ?? 0} require manual review. Human decisions remain pending.`
      );

    } catch (err) {
      setError(
        "AI analysis could not be completed: " +
        (err.message || "Unknown error")
      );
      await loadDashboard();
    } finally {
      setBusy(false);
    }
  }, [session, loadDashboard]);

  // CSV IMPORT AND AUTOMATIC ANALYSIS
  async function importCSV(event) {
    const file = event.target.files?.[0];
    if (!file) return;

    setBusy(true);
    setError("");
    setMessage("");

    try {
      const userId = session?.user?.id;
      if (!userId) throw new Error("Please sign in again.");

      const rows = parseCSV(await file.text());

      if (!rows.length) {
        throw new Error("No valid account rows found.");
      }

      const ownedRows = rows.map(row => ({
        ...row,
        user_id: userId,
      }));

      const { data: insertedAccounts, error } = await supabase
        .from("accounts")
        .insert(ownedRows)
        .select("*");

      if (error) throw error;

      if (!insertedAccounts?.length) {
        throw new Error(
          "Accounts were not returned after import. Check database permissions."
        );
      }

      setMessage(
        `${insertedAccounts.length} accounts imported. Starting AI analysis...`
      );

      await runAIAnalysis(insertedAccounts);

    } catch (err) {
      setError(err.message || "CSV import failed.");
      await loadDashboard();
    } finally {
      setBusy(false);
      event.target.value = "";
    }
  }

  // DASHBOARD METRICS
  const pending = accounts.filter(
    a => !["approved", "rejected"].includes(
      a.human_decision || a.approval_status || "pending"
    )
  );

  const approved = accounts.filter(
    a => (a.human_decision || a.approval_status) === "approved"
  );

  const rejected = accounts.filter(
    a => (a.human_decision || a.approval_status) === "rejected"
  );

  const mismatched = accounts.filter(
    a =>
      a.recommended_gtm_group &&
      a.current_gtm_group !== a.recommended_gtm_group
  );

  const aiRecommendApproval = accounts.filter(
    a => a.ai_recommendation === "approve"
  );

  const aiRecommendRejection = accounts.filter(
    a => a.ai_recommendation === "reject"
  );

  const aiManualReview = accounts.filter(
    a => a.ai_recommendation === "manual_review"
  );

  const aiAnalysed = accounts.filter(
    a => Boolean(a.ai_recommendation)
  );

  const humanApproved = approved;
  const humanRejected = rejected;
  const humanPending = pending;

  const alignment = accounts.length
    ? Math.round(
        ((accounts.length - mismatched.length) / accounts.length) * 100
      )
    : 0;

  const filteredAccounts = useMemo(() => {
    const term = search.toLowerCase();

    return accounts.filter(account =>
      [
        account.account_name,
        account.parent_account,
        account.territory,
        account.country,
        account.current_gtm_group,
        account.recommended_gtm_group,
        account.gtm_group_owner,
      ].filter(Boolean).some(value =>
        String(value).toLowerCase().includes(term)
      )
    );
  }, [accounts, search]);

  const insights = useMemo(
    () => getInsights(accounts),
    [accounts]
  );

  const isFounder = profile?.role === "founder";

  function changeTab(tab) {
    setActiveTab(tab);
    setError("");
    setMessage("");
  }

  function curatorAction(tab) {
    changeTab(tab);
    setShowCurator(false);
  }

  const pageTitles = {
    overview: "Overview",
    accounts: "Account Directory",
    approvals: "Approval Center",
    hierarchy: "Corporate Hierarchy",
    groups: "GTM Groups",
    "account-review": "Account Review",
  };

  // LOADING
  if (loading) {
    return (
      <div className="loading-screen">
        <div className="loader-orbit"><span>G</span></div>
        <h2>GTM ANALYZER</h2>
        <p>Initializing territory intelligence...</p>
      </div>
    );
  }

  // AUTHENTICATION
  if (!session) {
    return (
      <div className="auth-screen">
        <div className="auth-glow glow-one" />
        <div className="auth-glow glow-two" />

        <div className="auth-panel">
          <div className="brand-mark">G</div>

          <p className="eyebrow">INTELLIGENT GTM OPERATIONS</p>
          <h1>GTM <span>Analyzer</span></h1>

          <p className="auth-description">
            Validate accounts. Discover corporate relationships.
            Build smarter go-to-market territories.
          </p>

          <div className="auth-switch">
            <button
              className={authMode === "login" ? "selected" : ""}
              onClick={() => setAuthMode("login")}
              type="button"
            >Sign In</button>

            <button
              className={authMode === "signup" ? "selected" : ""}
              onClick={() => setAuthMode("signup")}
              type="button"
            >Create Account</button>
          </div>

          <form onSubmit={handleAuth} className="auth-form">
            {authMode === "signup" && (
              <label>
                Full Name
                <input
                  value={fullName}
                  onChange={e => setFullName(e.target.value)}
                  placeholder="Your full name"
                  required
                />
              </label>
            )}

            <label>
              Email Address
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="you@example.com"
                required
              />
            </label>

            <label>
              Password
              <input
                type="password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="Your password"
                minLength={6}
                required
              />
            </label>

            {error && <div className="alert error">{error}</div>}
            {message && <div className="alert success">{message}</div>}

            <button
              className="primary-button full-button"
              disabled={busy}
            >
              {busy
                ? "Please wait..."
                : authMode === "login"
                  ? "Sign In →"
                  : "Create Account →"}
            </button>
          </form>

          <p className="auth-footer">
            SECURE AUTHENTICATION · POWERED BY SUPABASE
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className={"app-shell " + (darkMode ? "dark-theme" : "light-theme")}>

      <aside className="sidebar">
        <div className="sidebar-brand">
          <div className="small-brand">G</div>
          <div>
            <strong>GTM ANALYZER</strong>
            <span>Territory Intelligence</span>
          </div>
        </div>

        <div className="sidebar-label">WORKSPACE</div>

        {navigation.map(([id, icon, label]) => (
          <button
            key={id}
            className={"nav-item " + (activeTab === id ? "active" : "")}
            onClick={() => changeTab(id)}
          >
            <span className="nav-icon">{icon}</span>
            {label}
            {id === "approvals" && pending.length > 0 && (
              <span className="nav-count">{pending.length}</span>
            )}
          </button>
        ))}

        {isFounder && (
          <>
            <div className="sidebar-label">ADMINISTRATION</div>
            <button
              className={"nav-item " + (activeTab === "groups" ? "active" : "")}
              onClick={() => changeTab("groups")}
            >
              <span className="nav-icon">◇</span>
              GTM Groups
            </button>
          </>
        )}

        <div className="sidebar-bottom">
          <div className="user-card">
            <div className="avatar">
              {(profile?.full_name || session.user.email || "U")
                .charAt(0).toUpperCase()}
            </div>
            <div className="user-details">
              <strong>{profile?.full_name || "Workspace User"}</strong>
              <span>{isFounder ? "Founder / Admin" : "Standard User"}</span>
            </div>
          </div>
          <button className="logout-button" onClick={logout}>
            ↪ Sign Out
          </button>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div>
            <span className="eyebrow">INTELLIGENCE WORKSPACE / 2026</span>
            <h2>{pageTitles[activeTab]}</h2>
          </div>

          <div className="topbar-right">
            <span className="live-indicator"><i /> Connected</span>
            <button className="icon-button" title="Refresh workspace" onClick={loadDashboard}>↻</button>
            <button className="icon-button" title="Toggle theme" onClick={() => setDarkMode(!darkMode)}>
              {darkMode ? "☼" : "☾"}
            </button>
          </div>
        </header>

        {error && <div className="alert error">{error}</div>}
        {message && <div className="alert success">{message}</div>}

        {/* ACCOUNT REVIEW */}
        {activeTab === "account-review" && selectedAccount && (
          <section className="content-section account-review-page">
            <div className="section-heading review-heading">
              <div>
                <span className="eyebrow">ACCOUNT INTELLIGENCE</span>
                <h2>{selectedAccount.account_name}</h2>
                <p>Review account intelligence, GTM alignment and AI recommendations.</p>
              </div>
              <button
                className="secondary-button"
                onClick={() => {
                  setSelectedAccount(null);
                  setActiveTab("accounts");
                }}
              >← Back to Account Directory</button>
            </div>

            <div className="review-columns">
              <div className="review-main-column">
                <div className="review-card">
                  <div className="review-card-heading">
                    <div>
                      <span className="eyebrow">COMPANY PROFILE</span>
                      <h3>Account Intelligence</h3>
                    </div>
                    <span className="status-pill">
                      {selectedAccount.account_type || "Direct"}
                    </span>
                  </div>

                  <div className="intelligence-grid">
                    {[
                      ["Parent Account", selectedAccount.parent_account],
                      ["Country", selectedAccount.country],
                      ["Territory", selectedAccount.territory],
                      ["Employee Count", numberFormat(selectedAccount.employee_count)],
                      ["Annual Revenue", selectedAccount.annual_revenue],
                      ["Account Type", selectedAccount.account_type],
                      ["Current Account Segment", selectedAccount.gtm_account_segment],
                      ["Recommended Account Segment", selectedAccount.recommended_gtm_segment],
                      ["Current GTM Group", selectedAccount.current_gtm_group],
                      ["Recommended GTM Group", selectedAccount.recommended_gtm_group],
                      ["GTM Group Owner", selectedAccount.gtm_group_owner],
                      ["Public Sector", selectedAccount.public_sector === true ? "Yes" : selectedAccount.public_sector === false ? "No" : "Not classified"],
                    ].map(([label, value]) => (
                      <div className="intelligence-item" key={label}>
                        <span>{label}</span>
                        <strong>{value || "—"}</strong>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="review-card ai-review-card">
                  <div className="review-card-heading">
                    <div>
                      <span className="eyebrow">AI CURATOR ANALYSIS</span>
                      <h3>AI Recommendation</h3>
                    </div>
                    <span className={"recommendation-badge " + (selectedAccount.ai_recommendation || "unanalysed")}>
                      {selectedAccount.ai_recommendation || "Not analysed"}
                    </span>
                  </div>

                  <div className="ai-result-grid">
                    <div>
                      <span>Recommended GTM Group</span>
                      <strong>{selectedAccount.recommended_gtm_group || "—"}</strong>
                    </div>
                    <div>
                      <span>Recommended Segment</span>
                      <strong>{selectedAccount.recommended_gtm_segment || "—"}</strong>
                    </div>
                    <div>
                      <span>AI Confidence</span>
                      <strong>{selectedAccount.ai_confidence ?? "—"}</strong>
                    </div>
                    <div>
                      <span>Analysis Date</span>
                      <strong>
                        {selectedAccount.ai_analyzed_at
                          ? new Date(selectedAccount.ai_analyzed_at).toLocaleString()
                          : "Not analysed"}
                      </strong>
                    </div>
                  </div>

                  <div className="rationale-box">
                    <span>AI RATIONALE</span>
                    <p>{selectedAccount.ai_recommendation_reason || "No recommendation explanation available."}</p>
                  </div>

                  <p className="subtle-text">
                    AI recommendations are advisory. The final account decision remains with the human reviewer.
                  </p>
                </div>
              </div>

              <div className="review-side-column">
                <div className="review-card decision-summary-card">
                  <span className="eyebrow">ASSIGNMENT COMPARISON</span>
                  <h3>GTM Alignment</h3>

                  <div className="assignment-box">
                    <span>Current Assignment</span>
                    <strong>{selectedAccount.current_gtm_group || "Unassigned"}</strong>
                  </div>

                  <div className="assignment-arrow">↓</div>

                  <div className="assignment-box recommended">
                    <span>AI Recommended Assignment</span>
                    <strong>{selectedAccount.recommended_gtm_group || "No recommendation"}</strong>
                  </div>

                  <div className="review-status-row">
                    <span>Human Decision</span>
                    <strong>{selectedAccount.human_decision || selectedAccount.approval_status || "Pending"}</strong>
                  </div>
                  <div className="review-status-row">
                    <span>Approval Status</span>
                    <strong>{selectedAccount.approval_status || "Pending"}</strong>
                  </div>
                </div>

                <div className="review-card human-review-card">
                  <span className="eyebrow">HUMAN CONTROL</span>
                  <h3>Reviewer Decision</h3>
                  <p>Review the AI recommendation before making a final decision.</p>

                  <label className="review-comment-label">
                    Review Comments
                    <textarea
                      placeholder="Document your reasoning, concerns or approval notes..."
                      value={selectedAccount.human_review_comments || ""}
                      onChange={event =>
                        setSelectedAccount(previous => ({
                          ...previous,
                          human_review_comments: event.target.value,
                        }))
                      }
                    />
                  </label>

                  <button
                    className="secondary-button full-button"
                    disabled={busy}
                    onClick={saveReviewComments}
                  >{busy ? "Saving..." : "Save Review Comments"}</button>

                  <div className="decision-buttons review-decision-buttons">
                    <button
                      className="approve-button"
                      disabled={busy || !selectedAccount.recommended_gtm_group || selectedAccount.approval_status === "approved"}
                      onClick={() => onDecisionFromReview("approved")}
                    >Approve</button>
                    <button
                      className="reject-button"
                      disabled={busy || selectedAccount.approval_status === "rejected"}
                      onClick={() => onDecisionFromReview("rejected")}
                    >Reject</button>
                  </div>

                  <p className="subtle-text">
                    Approval applies the recommended group. Rejection retains the current group.
                  </p>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* OVERVIEW */}
        {activeTab === "overview" && (
          <>
            <section className="hero-card">
              <div className="hero-content">
                <span className="hero-tag">✦ GTM INTELLIGENCE PLATFORM</span>
                <h1>Make every<br /><span>account count.</span></h1>
                <p>Your command center for smarter account alignment, corporate relationships and territory decisions.</p>
                <button className="hero-button" onClick={() => changeTab("accounts")}>
                  Explore Accounts <span>→</span>
                </button>
              </div>

              <div className="hero-visual">
                <div className="hero-orbit orbit-a" />
                <div className="hero-orbit orbit-b" />
                <div className="hero-core">GTM</div>
                <div className="floating-chip chip-a">✦ AI Insights</div>
                <div className="floating-chip chip-b">↗ Alignment</div>
                <div className="floating-chip chip-c">◎ Intelligence</div>
              </div>
              <div className="hero-decoration">G</div>
            </section>

            <div className="section-heading">
              <div>
                <span className="eyebrow">YOUR PERFORMANCE</span>
                <h3>Workspace Overview</h3>
              </div>
              <span className="subtle-text">Live database metrics</span>
            </div>

            <section className="stats-grid">
              <StatCard icon="▦" label="Total Accounts" value={accounts.length} detail="Accounts in workspace" />
              <StatCard icon="✦" label="AI Recommend Approval" value={aiRecommendApproval.length} detail="AI recommendation only" accent="green" />
              <StatCard icon="×" label="AI Recommend Rejection" value={aiRecommendRejection.length} detail="AI recommendation only" accent="purple" />
              <StatCard icon="◷" label="AI Manual Review" value={aiManualReview.length} detail="Requires human assessment" />
              <StatCard icon="✓" label="Human Approved" value={humanApproved.length} detail="Final human decisions" accent="green" />
              <StatCard icon="×" label="Human Rejected" value={humanRejected.length} detail="Final human decisions" />
              <StatCard icon="◷" label="Human Pending" value={humanPending.length} detail="Awaiting human decision" />
              <StatCard icon="↗" label="GTM Alignment" value={alignment + "%"} detail="Current assignment alignment" accent="purple" />
            </section>
            <ChartSection accounts={accounts} groups={groups} />

            <section className="overview-grid">
              <div className="panel alignment-panel">
                <div className="panel-heading">
                  <div>
                    <span className="eyebrow">ACCOUNT HEALTH</span>
                    <h3>Alignment Intelligence</h3>
                  </div>
                  <span className="mini-badge">LIVE</span>
                </div>

                <div className="alignment-content">
                  <div className="alignment-ring" style={{ "--progress": alignment + "%" }}>
                    <div><strong>{alignment}%</strong><span>Aligned</span></div>
                  </div>
                  <div className="alignment-legend">
                    <div><i className="dot-green" />Aligned accounts<strong>{accounts.length - mismatched.length}</strong></div>
                    <div><i className="dot-purple" />Needs review<strong>{mismatched.length}</strong></div>
                    <div><i className="dot-muted" />Rejected<strong>{rejected.length}</strong></div>
                  </div>
                </div>
              </div>

              <div className="panel activity-panel">
                <div className="panel-heading">
                  <div><span className="eyebrow">WORKFLOW</span><h3>Approval Activity</h3></div>
                  <button className="text-button" onClick={() => changeTab("approvals")}>View all →</button>
                </div>
                <ActivityRow icon="◷" title="Pending reviews" detail="Waiting for your decision" value={humanPending.length} />
                <ActivityRow icon="✓" title="Approved accounts" detail="Human decisions completed" value={humanApproved.length} />
                <ActivityRow icon="×" title="Rejected accounts" detail="Human decisions completed" value={humanRejected.length} />
                <ActivityRow icon="✦" title="AI analysed" detail="Accounts with AI recommendations" value={aiAnalysed.length} />
              </div>
            </section>

            <section className="panel">
              <div className="panel-heading">
                <div><span className="eyebrow">LATEST RECORDS</span><h3>Recent Accounts</h3><p>Your latest account records and GTM assignments.</p></div>
                <button className="secondary-button" onClick={() => changeTab("accounts")}>View Directory →</button>
              </div>
              <AccountTable
                accounts={accounts.slice(0, 5)}
                onDecision={decideAccount}
                onOpenAccount={account => { setSelectedAccount(account); changeTab("account-review"); }}
                busy={busy}
              />
            </section>
          </>
        )}

        {/* ACCOUNT DIRECTORY */}
        {activeTab === "accounts" && (
          <section className="panel">
            <div className="panel-heading">
              <div><span className="eyebrow">CRM INTELLIGENCE</span><h3>Account Directory</h3><p>Review existing assignments and recommended GTM groups.</p></div>
              <div className="action-group">
                <label className="secondary-button upload-button">
                  ↑ Import CSV
                  <input type="file" accept=".csv" onChange={importCSV} hidden disabled={busy} />
                </label>
                <button className="primary-button" onClick={() => setShowForm(!showForm)}>+ Add Account</button>
              </div>
            </div>

            {showForm && (
              <form className="account-form" onSubmit={saveAccount}>
                <h3>New Account Record</h3>
                <div className="form-grid">
                  {[
                    ["account_name", "Account Name"],
                    ["parent_account", "Parent Account"],
                    ["country", "Country"],
                    ["territory", "Territory"],
                    ["employee_count", "Employee Count"],
                    ["annual_revenue", "Annual Revenue"],
                    ["gtm_account_segment", "Account Segment"],
                    ["gtm_group_owner", "GTM Group Owner"],
                  ].map(([key, label]) => (
                    <label key={key}>
                      {label}
                      <input
                        type={key === "employee_count" ? "number" : "text"}
                        value={form[key] ?? ""}
                        onChange={e => setForm({ ...form, [key]: e.target.value })}
                        required={key === "account_name"}
                      />
                    </label>
                  ))}

                  {["current_gtm_group", "recommended_gtm_group"].map(key => (
                    <label key={key}>
                      {key === "current_gtm_group" ? "Current GTM Group" : "Recommended GTM Group"}
                      <select value={form[key]} onChange={e => setForm({ ...form, [key]: e.target.value })}>
                        <option value="">Select group</option>
                        {groups.map(group => <option key={group.id} value={group.name}>{group.name}</option>)}
                      </select>
                    </label>
                  ))}

                  <label>
                    Account Type
                    <select value={form.account_type} onChange={e => setForm({ ...form, account_type: e.target.value })}>
                      {["Direct", "Parent", "Subsidiary", "Related Entity"].map(value => <option key={value}>{value}</option>)}
                    </select>
                  </label>
                </div>

                <div className="action-group">
                  <button className="primary-button" disabled={busy}>{busy ? "Saving..." : "Save Account"}</button>
                  <button type="button" className="secondary-button" onClick={() => setShowForm(false)}>Cancel</button>
                </div>
              </form>
            )}

            <div className="search-bar">
              <span>⌕</span>
              <input placeholder="Search accounts, groups, territories..." value={search} onChange={e => setSearch(e.target.value)} />
              <span className="search-total">{filteredAccounts.length} records</span>
            </div>

            <AccountTable
              accounts={filteredAccounts}
              onDecision={decideAccount}
              onOpenAccount={account => { setSelectedAccount(account); changeTab("account-review"); }}
              busy={busy}
              showDecisions
            />
          </section>
        )}

        {/* APPROVAL CENTER */}
        {activeTab === "approvals" && (
          <section className="panel">
            <div className="panel-heading">
              <div><span className="eyebrow">DECISION MANAGEMENT</span><h3>Approval Center</h3><p>Approve a recommended group or retain the current assignment.</p></div>
              <span className="status-pill pending">{humanPending.length} Pending</span>
            </div>
            <AccountTable
              accounts={pending}
              onDecision={decideAccount}
              onOpenAccount={account => { setSelectedAccount(account); changeTab("account-review"); }}
              busy={busy}
              showDecisions
            />
          </section>
        )}

        {/* CORPORATE HIERARCHY */}
        {activeTab === "hierarchy" && (
          <section className="panel">
            <div className="panel-heading">
              <div><span className="eyebrow">CORPORATE INTELLIGENCE</span><h3>Account Hierarchy</h3><p>Explore parent accounts and related entities.</p></div>
            </div>
            <div className="hierarchy-list">
              {accounts.map(account => (
                <div className="hierarchy-item" key={account.id}>
                  <div className="hierarchy-node">
                    <span className="node-icon">◇</span>
                    <div><strong>{account.account_name}</strong><span>{account.account_type || "Account"}</span></div>
                  </div>
                  <div className="hierarchy-connector">
                    <span>Parent: {account.parent_account || "No parent assigned"}</span>
                    <span>GTM: {account.current_gtm_group || "Unassigned"}</span>
                  </div>
                </div>
              ))}
              {!accounts.length && <EmptyState />}
            </div>
          </section>
        )}

        {/* FOUNDER GROUPS */}
        {activeTab === "groups" && isFounder && (
          <section className="panel">
            <div className="panel-heading">
              <div><span className="eyebrow">ADMINISTRATION</span><h3>GTM Groups</h3><p>Available go-to-market groups.</p></div>
            </div>
            <div className="group-grid">
              {groups.map(group => (
                <div className="group-card" key={group.id}>
                  <div className="group-symbol">◇</div>
                  <h3>{group.name}</h3>
                  <p>{group.description || "GTM account group"}</p>
                  <span>{accounts.filter(account => account.current_gtm_group === group.name).length} accounts</span>
                </div>
              ))}
              {!groups.length && <EmptyState />}
            </div>
          </section>
        )}

        <footer className="app-footer">
          GTM ANALYZER <span>·</span> INTELLIGENT TERRITORY MANAGEMENT
          <span className="footer-right">BUILT FOR BETTER GTM DECISIONS</span>
        </footer>
      </main>

      {/* PERMANENT 3D AI CURATOR */}
      <button
        type="button"
        className={"curator-launcher curator-" + curatorActivity + (showCurator ? " curator-active" : "")}
        onClick={() => setShowCurator(!showCurator)}
        aria-label="Open GTM AI Curator"
        aria-expanded={showCurator}
      >
        <span className="curator-robot-stage">
          <span className="robot-aura" />
          <span className="robot-orbit" />
          <div className="curator-3d-canvas">
            <CuratorRobot3D activity={curatorActivity} />
          </div>
        </span>
        <span className="curator-launcher-label">
          <strong>GTM AI CURATOR</strong>
          <small>
            {curatorActivity === "working" ? "Working on your task..." : curatorActivity === "complete" ? "Task completed!" : "Your Intelligence Assistant"}
          </small>
        </span>
        <span className="curator-launcher-star">✦</span>
      </button>

      {showCurator && (
        <aside className="curator-panel">
          <div className="curator-header">
            <div className="curator-avatar">✦</div>
            <div><strong>GTM Intelligence Curator</strong><span><i /> ONLINE · WORKSPACE ASSISTANT</span></div>
            <button type="button" onClick={() => setShowCurator(false)}>×</button>
          </div>

          <div className="curator-body">
            <div className="curator-greeting">
              <span className="eyebrow">YOUR AI ASSISTANT</span>
              <h3>Hello, {profile?.full_name?.split(" ")[0] || "there"}!</h3>
              <p>I'm your GTM Intelligence Curator. I help monitor account alignment, identify territory inconsistencies and manage GTM decisions.</p>
            </div>

            <div className="curator-insight-title">LIVE WORKSPACE INTELLIGENCE</div>
            <div className="curator-metrics">
              <CuratorMetric label="ACCOUNTS" value={accounts.length} />
              <CuratorMetric label="PENDING" value={humanPending.length} />
              <CuratorMetric label="ALIGNMENT" value={alignment + "%"} />
            </div>

            <div className="curator-insight-title">AI RECOMMENDATIONS</div>
            <div className="curator-metrics">
              <CuratorMetric label="APPROVE" value={aiRecommendApproval.length} />
              <CuratorMetric label="REJECT" value={aiRecommendRejection.length} />
              <CuratorMetric label="MANUAL" value={aiManualReview.length} />
            </div>

            <div className="curator-insight-title">INTELLIGENCE INSIGHTS</div>
            {insights.map((insight, index) => (
              <div className="insight-card" key={index}><span>✧</span>{insight}</div>
            ))}

            <div className="insight-card">
              <span>✓</span>
              <div><strong>{humanApproved.length} Approved · {humanRejected.length} Rejected</strong><br />Current human approval decisions.</div>
            </div>

            <div className="curator-insight-title">QUICK ACTIONS</div>
            {[
              ["▦", "Explore Account Directory", "accounts"],
              ["✓", "Review Pending Approvals", "approvals"],
              ["⌘", "Explore Corporate Hierarchy", "hierarchy"],
              ...(isFounder ? [["◇", "Manage GTM Groups", "groups"]] : []),
            ].map(([icon, label, tab]) => (
              <button className="curator-action" key={tab} onClick={() => curatorAction(tab)}>
                <span>{icon}</span>{label}<b>→</b>
              </button>
            ))}

            <p className="curator-disclaimer">AI recommendations are advisory. Final GTM assignment decisions remain under human control.</p>
          </div>
        </aside>
      )}
    </div>
  );
}

// REUSABLE COMPONENTS
function StatCard({ icon, label, value, detail, accent = "" }) {
  return (
    <div className={"stat-card " + accent}>
      <div className="stat-top"><span>{label}</span><div className="stat-icon">{icon}</div></div>
      <strong>{value}</strong>
      <small>{detail}</small>
    </div>
  );
}

function ActivityRow({ icon, title, detail, value }) {
  return (
    <div className="activity-row">
      <div className="activity-icon">{icon}</div>
      <div><strong>{title}</strong><span>{detail}</span></div>
      <b>{value}</b>
    </div>
  );
}

function CuratorMetric({ label, value }) {
  return <div className="curator-metric"><span>{label}</span><strong>{value}</strong></div>;
}

function EmptyState() {
  return (
    <div className="empty-state">
      <div>◇</div>
      <h3>No records found</h3>
      <p>Records will appear here when accounts are added.</p>
    </div>
  );
}

// ACCOUNT TABLE
function AccountTable({ accounts, onDecision, onOpenAccount, busy, showDecisions = false }) {
  if (!accounts.length) return <EmptyState />;

  return (
    <div className="table-scroll">
      <table className="account-table">
        <thead>
          <tr>
            <th>ACCOUNT</th>
            <th>PARENT</th>
            <th>COUNTRY</th>
            <th>TERRITORY</th>
            <th>CURRENT GTM</th>
            <th>RECOMMENDED GTM</th>
            <th>AI RECOMMENDATION</th>
            <th>STATUS</th>
            <th>ACTION</th>
          </tr>
        </thead>
        <tbody>
          {accounts.map(account => (
            <tr
              key={account.id}
              className="clickable-account-row"
              onClick={() => onOpenAccount?.(account)}
              onKeyDown={event => {
                if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) {
                  event.preventDefault();
                  onOpenAccount?.(account);
                }
              }}
              tabIndex={0}
              role="button"
              title="Open account review"
            >
              <td><strong>{account.account_name}</strong></td>
              <td>{account.parent_account || "—"}</td>
              <td>{account.country || "—"}</td>
              <td>{account.territory || "—"}</td>
              <td>{account.current_gtm_group || "—"}</td>
              <td>{account.recommended_gtm_group || "—"}</td>
              <td><span className={"recommendation-badge " + (account.ai_recommendation || "unanalysed")}>{account.ai_recommendation || "Not analysed"}</span></td>
              <td><span className={"status-pill " + (account.approval_status || "pending")}>{account.approval_status || "pending"}</span></td>
              <td>
                {(showDecisions || (account.approval_status || "pending") === "pending") && account.recommended_gtm_group ? (
                  <div className="decision-buttons">
                    <button className="approve-button" disabled={busy || account.approval_status === "approved"} onClick={event => { event.stopPropagation(); onDecision(account, "approved"); }}>Approve</button>
                    <button className="reject-button" disabled={busy || account.approval_status === "rejected"} onClick={event => { event.stopPropagation(); onDecision(account, "rejected"); }}>Reject</button>
                  </div>
                ) : <span className="muted">—</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// 3D ROBOT MODEL
function CuratorRobotModel({ activity = "idle" }) {
  const robot = useRef();
  const head = useRef();
  const leftArm = useRef();
  const rightArm = useRef();
  const leftEye = useRef();
  const rightEye = useRef();
  const antenna = useRef();
  const energyRing = useRef();

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const working = activity === "working";
    const complete = activity === "complete";
    const speed = working ? 4.5 : complete ? 3.2 : 1.5;
    const amplitude = working ? 0.15 : complete ? 0.11 : 0.045;

    if (robot.current) {
      robot.current.position.y = Math.sin(t * speed) * amplitude;
      robot.current.rotation.y = Math.sin(t * (working ? 2.5 : 0.65)) * (working ? 0.24 : 0.09);
      robot.current.rotation.z = Math.sin(t * 0.8) * 0.025;
    }

    if (head.current) {
      head.current.rotation.z = Math.sin(t * (working ? 3 : 0.9)) * (working ? 0.09 : 0.025);
      head.current.rotation.x = Math.sin(t * 0.7) * 0.025;
    }

    if (leftArm.current && rightArm.current) {
      leftArm.current.rotation.z = Math.sin(t * (working ? 7 : complete ? 5 : 1.5)) * (working ? 0.48 : complete ? 0.7 : 0.12);
      rightArm.current.rotation.z = -Math.sin(t * (working ? 7 : complete ? 5 : 1.5)) * (working ? 0.48 : complete ? 0.7 : 0.12);
    }

    const eyeGlow = 2.3 + Math.sin(t * (working ? 5 : 1.5)) * 0.55;
    if (leftEye.current?.material) leftEye.current.material.emissiveIntensity = eyeGlow;
    if (rightEye.current?.material) rightEye.current.material.emissiveIntensity = eyeGlow;

    if (antenna.current) {
      antenna.current.scale.setScalar(1 + Math.sin(t * (working ? 7 : 2)) * (working ? 0.16 : 0.045));
    }

    if (energyRing.current) {
      energyRing.current.rotation.z = t * (working ? 1.4 : 0.25);
      energyRing.current.rotation.x = Math.sin(t * 0.5) * 0.12;
    }
  });

  const shellMaterial = { color: "#eaf7ff", metalness: 0.55, roughness: 0.2 };
  const blueMaterial = { color: "#1679dc", metalness: 0.58, roughness: 0.23 };

  return (
    <group ref={robot} scale={0.88}>
      <mesh position={[0, -0.66, 0]} castShadow>
        <capsuleGeometry args={[0.25, 0.24, 8, 24]} />
        <meshStandardMaterial {...blueMaterial} />
      </mesh>

      <mesh position={[0, -0.62, 0.19]} scale={[0.72, 0.65, 0.2]}>
        <sphereGeometry args={[0.22, 32, 32]} />
        <meshStandardMaterial {...shellMaterial} />
      </mesh>

      <mesh position={[0, -0.63, 0.265]}>
        <circleGeometry args={[0.045, 32]} />
        <meshBasicMaterial color="#36eaff" />
      </mesh>

      {[-1, 1].map(side => (
        <mesh key={side} position={[side * 0.16, -0.92, 0.02]} rotation={[0, 0, side * -0.12]}>
          <capsuleGeometry args={[0.09, 0.09, 6, 16]} />
          <meshStandardMaterial {...blueMaterial} />
        </mesh>
      ))}

      <group ref={leftArm} position={[-0.39, -0.57, 0.02]}>
        <mesh rotation={[0, 0, -0.5]}>
          <capsuleGeometry args={[0.085, 0.23, 8, 20]} />
          <meshStandardMaterial {...shellMaterial} />
        </mesh>
        <mesh position={[-0.07, -0.17, 0.01]}>
          <sphereGeometry args={[0.095, 24, 24]} />
          <meshStandardMaterial {...blueMaterial} />
        </mesh>
      </group>

      <group ref={rightArm} position={[0.39, -0.57, 0.02]}>
        <mesh rotation={[0, 0, 0.5]}>
          <capsuleGeometry args={[0.085, 0.23, 8, 20]} />
          <meshStandardMaterial {...shellMaterial} />
        </mesh>
        <mesh position={[0.07, -0.17, 0.01]}>
          <sphereGeometry args={[0.095, 24, 24]} />
          <meshStandardMaterial {...blueMaterial} />
        </mesh>
      </group>

      <group ref={head} position={[0, 0.18, 0]}>
        <mesh castShadow>
          <sphereGeometry args={[0.82, 64, 64]} />
          <meshStandardMaterial {...shellMaterial} />
        </mesh>

        <mesh position={[0, 0.49, 0.1]} scale={[0.85, 0.35, 0.72]}>
          <sphereGeometry args={[0.55, 48, 48]} />
          <meshStandardMaterial {...blueMaterial} />
        </mesh>

        <mesh position={[0, -0.02, 0.69]} scale={[0.82, 0.61, 0.18]}>
          <sphereGeometry args={[0.74, 64, 64]} />
          <meshStandardMaterial color="#061c36" metalness={0.72} roughness={0.12} />
        </mesh>

        <mesh ref={leftEye} position={[-0.245, 0.065, 0.855]} scale={[1, 1.2, 0.7]}>
          <sphereGeometry args={[0.135, 48, 48]} />
          <meshStandardMaterial color="#8dfaff" emissive="#00dfff" emissiveIntensity={2.5} roughness={0.1} />
        </mesh>

        <mesh ref={rightEye} position={[0.245, 0.065, 0.855]} scale={[1, 1.2, 0.7]}>
          <sphereGeometry args={[0.135, 48, 48]} />
          <meshStandardMaterial color="#8dfaff" emissive="#00dfff" emissiveIntensity={2.5} roughness={0.1} />
        </mesh>

        {[-1, 1].map(side => (
          <mesh key={side} position={[side * 0.275, 0.12, 0.953]}>
            <sphereGeometry args={[0.035, 20, 20]} />
            <meshBasicMaterial color="#ffffff" />
          </mesh>
        ))}

        <mesh position={[0, -0.22, 0.85]}>
          <torusGeometry args={[0.075, 0.012, 12, 32, Math.PI]} />
          <meshBasicMaterial color="#65eaff" />
        </mesh>

        {[-1, 1].map(side => (
          <group key={side} position={[side * 0.78, 0.03, 0]}>
            <mesh>
              <sphereGeometry args={[0.2, 40, 40]} />
              <meshStandardMaterial {...blueMaterial} />
            </mesh>
            <mesh position={[0, 0, 0.15]}>
              <sphereGeometry args={[0.09, 24, 24]} />
              <meshStandardMaterial color="#55eaff" emissive="#00cfff" emissiveIntensity={2} />
            </mesh>
          </group>
        ))}

        <mesh position={[0, 0.86, 0]}>
          <cylinderGeometry args={[0.025, 0.04, 0.22, 24]} />
          <meshStandardMaterial {...blueMaterial} />
        </mesh>

        <mesh ref={antenna} position={[0, 0.99, 0]}>
          <sphereGeometry args={[0.075, 32, 32]} />
          <meshStandardMaterial color="#5cf5ff" emissive="#00cfff" emissiveIntensity={3} />
        </mesh>
      </group>

      <mesh ref={energyRing} position={[0, -0.13, 0]} rotation={[Math.PI / 2.5, 0, 0]}>
        <torusGeometry args={[1.12, 0.012, 12, 100]} />
        <meshBasicMaterial color="#36eaff" transparent opacity={activity === "working" ? 0.95 : 0.48} />
      </mesh>
    </group>
  );
}

function CuratorRobot3D({ activity = "idle" }) {
  return (
    <Canvas camera={{ position: [0, 0, 4.4], fov: 38 }} dpr={[1, 1.5]} gl={{ alpha: true, antialias: true, powerPreference: "high-performance" }}>
      <ambientLight intensity={1.4} />
      <directionalLight position={[3, 4, 5]} intensity={2.3} />
      <pointLight position={[-3, 1, 3]} color="#18dfff" intensity={3} />
      <pointLight position={[2, -2, 2]} color="#356aff" intensity={2} />
      <CuratorRobotModel activity={activity} />
    </Canvas>
  );
}
