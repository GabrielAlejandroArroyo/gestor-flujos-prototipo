/**
 * Verifies the server can read Supabase with SUPABASE_SERVICE_ROLE_KEY (never prints secrets).
 *
 * Usage (from gestor-app/):
 *   node scripts/check-supabase-server.mjs --load-env
 *
 * Exit 0 when query succeeds; exit 1 when env or grants are wrong.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";
import nextEnv from "@next/env";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
if (process.argv.includes("--load-env")) {
  nextEnv.loadEnvConfig(root);
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
const serviceRole = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

const summary = {
  hasUrl: Boolean(url),
  hasServiceRole: Boolean(serviceRole),
  sessionSecretLength: process.env.SESSION_SECRET?.trim().length ?? 0,
};

if (!url || !serviceRole) {
  console.log(JSON.stringify({ ...summary, queryOk: false, queryError: "missing_url_or_service_role" }, null, 2));
  process.exit(1);
}

const client = createClient(url, serviceRole, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const { data, error } = await client.from("app_users").select("username").limit(1);

console.log(
  JSON.stringify(
    {
      ...summary,
      queryOk: !error,
      queryError: error?.message ?? null,
      sampleUserCount: data?.length ?? 0,
    },
    null,
    2,
  ),
);
process.exit(error ? 1 : 0);