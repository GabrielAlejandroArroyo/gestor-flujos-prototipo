import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/** Automated tests set GESTOR_FORCE_MEMORY_DB=1 so they never reach a real Supabase project. */
export function isMemoryDbForced(): boolean {
  return process.env.GESTOR_FORCE_MEMORY_DB === "1";
}

export class PersistenceNotConfiguredError extends Error {
  constructor() {
    super(
      "Falta configurar la base: definí NEXT_PUBLIC_SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY. " +
        "Para pruebas automatizadas usá GESTOR_FORCE_MEMORY_DB=1.",
    );
    this.name = "PersistenceNotConfiguredError";
  }
}

export function createSupabaseServerClient(): SupabaseClient | null {
  if (isMemoryDbForced()) return null;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceRoleKey) return null;

  return createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Requires a configured Supabase client; throws when env vars are missing (unless memory DB is forced). */
export function requireSupabaseServerClient(): SupabaseClient {
  const client = createSupabaseServerClient();
  if (!client) throw new PersistenceNotConfiguredError();
  return client;
}

export function isSupabaseConfigured(): boolean {
  if (isMemoryDbForced()) return false;
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}