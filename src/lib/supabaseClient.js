import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = (import.meta.env?.VITE_SUPABASE_URL || "").trim();
const SUPABASE_ANON_KEY = (import.meta.env?.VITE_SUPABASE_ANON_KEY || "").trim();

function isValidEnvValue(val) {
  if (!val) return false;
  if (val.includes("your-project-ref") || val.includes("your-supabase-anon-key")) return false;
  return true;
}

export function isSupabaseConfigured() {
  return isValidEnvValue(SUPABASE_URL) && isValidEnvValue(SUPABASE_ANON_KEY);
}

let cachedClient = null;

export function getSupabaseClient() {
  if (!isSupabaseConfigured()) return null;
  if (!cachedClient) {
    cachedClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: false,
        autoRefreshToken: false
      }
    });
  }
  return cachedClient;
}
