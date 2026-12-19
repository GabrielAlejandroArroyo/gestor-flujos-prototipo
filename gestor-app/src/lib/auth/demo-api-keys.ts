import { CLIENT_DEMO_A_ID, CLIENT_DEMO_B_ID } from "@/lib/auth/client-ids";

/** Demo tokens for local / E2E (same spirit as mock passwords). */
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
