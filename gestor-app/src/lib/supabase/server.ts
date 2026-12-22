import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/** Automated tests set GESTOR_FORCE_MEMORY_DB=1 so they never reach a real Supabase project. */
export function isMemoryDbForced(): boolean {
  return process.env.GESTOR_FORCE_MEMORY_DB === "1";
}

let warnedMissingServiceRole = false;

export function createSupabaseServerClient(): SupabaseClient | null {
  if (isMemoryDbForced()) return null;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url) return null;
  if (!serviceRoleKey) {
    if (process.env.NODE_ENV === "development" && !warnedMissingServiceRole) {
      warnedMissingServiceRole = true;
      console.warn(
        "[gestor] NEXT_PUBLIC_SUPABASE_URL is set but SUPABASE_SERVICE_ROLE_KEY is missing. " +
          "The server will not use Supabase until the service role key is configured.",
      );
    }
    return null;
  }

  return createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function isSupabaseConfigured(): boolean {
  if (isMemoryDbForced()) return false;
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}