import { CLIENT_DEMO_A_ID, CLIENT_DEMO_B_ID } from "@/lib/auth/client-ids";

/** Demo tokens for E2E only; rejected unless {@link areDemoApiKeysEnabled} is true. */
export const DEMO_API_KEY_A = "gf_demo_a_e2e_token_001";
export const DEMO_API_KEY_B = "gf_demo_b_e2e_token_001";

export const DEMO_API_KEY_ROWS = [
  {
    id: "key_demo_a",
    client_id: CLIENT_DEMO_A_ID,
    name: "Herramienta demo A",
    token: DEMO_API_KEY_A,
    active: true,
  },
  {
    id: "key_demo_b",
    client_id: CLIENT_DEMO_B_ID,
    name: "Herramienta demo B",
    token: DEMO_API_KEY_B,
    active: true,
  },
] as const;

const DEMO_TOKENS = new Set<string>(DEMO_API_KEY_ROWS.map((k) => k.token));
const DEMO_IDS = new Set<string>(DEMO_API_KEY_ROWS.map((k) => k.id));

/** Never true in production, even with GESTOR_ALLOW_DEMO_KEYS=1. */
export function areDemoApiKeysEnabled(): boolean {
  if (process.env.NODE_ENV === "production") return false;
  return process.env.GESTOR_ALLOW_DEMO_KEYS === "1" || process.env.NODE_ENV === "test";
}

export function isDemoApiKeyToken(token: string): boolean {
  return DEMO_TOKENS.has(token.trim());
}

export function isDemoApiKeyId(id: string): boolean {
  return DEMO_IDS.has(id);
}

/** Drops demo key rows (by id or token) unless demo keys are enabled. */
export function withoutDisabledDemoKeys<T extends { id: string; token: string }>(rows: T[]): T[] {
  if (areDemoApiKeysEnabled()) return rows;
  return rows.filter((r) => !isDemoApiKeyId(r.id) && !isDemoApiKeyToken(r.token));
}
