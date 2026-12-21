import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/** Automated tests set GESTOR_FORCE_MEMORY_DB=1 so they never reach a real Supabase project. */
export function isMemoryDbForced(): boolean {
  return process.env.GESTOR_FORCE_MEMORY_DB === "1";
}

export function createSupabaseServerClient(): SupabaseClient | null {
  if (isMemoryDbForced()) return null;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key) return null;

  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function isSupabaseConfigured(): boolean {
  if (isMemoryDbForced()) return false;
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      (process.env.SUPABASE_SERVICE_ROLE_KEY ||
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
  );
}
