
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = "https://pzyyjtfgiewleomudopl.supabase.co";

const supabaseAnonKey = "sb_publishable_ZFgq7TuTb_78RBOBmjm-ig_elHVPmUt";

export const supabase = createClient(supabaseUrl, supabaseAnonKey);
