type Env = Record<string, string | undefined>;

const ENV_KEYS = [
  "NODE_ENV",
  "SESSION_SECRET",
  "GESTOR_ALLOW_DEMO_KEYS",
  "GESTOR_FORCE_MEMORY_DB",
  "SWF_E2E_LIVE_SUPABASE",
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
] as const;

/** Runs `fn` with a patched process.env and always restores it; Supabase vars are blanked. */
export async function withEnv<T>(patch: Env, fn: () => T | Promise<T>): Promise<T> {
  const env = process.env as Env;
  const saved = Object.fromEntries(ENV_KEYS.map((k) => [k, env[k]]));
  const blankSupabase: Env = {
    NEXT_PUBLIC_SUPABASE_URL: undefined,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: undefined,
    SUPABASE_SERVICE_ROLE_KEY: undefined,
  };
  for (const [k, v] of Object.entries({ ...blankSupabase, ...patch })) {
    if (v === undefined) delete env[k];
    else env[k] = v;
  }
  try {
    return await fn();
  } finally {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete env[k];
      else env[k] = v;
    }
  }
}
