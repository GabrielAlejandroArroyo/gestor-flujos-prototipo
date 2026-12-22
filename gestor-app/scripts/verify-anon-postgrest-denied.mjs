/**
 * Verifies that PostgREST denies anon SELECT/POST after migration 20251222000000_revoke_anon_data_api.
 *
 * Usage (from gestor-app/, after db push on the target project):
 *   node scripts/verify-anon-postgrest-denied.mjs --load-env
 * or:
 *   set NEXT_PUBLIC_SUPABASE_URL=...
 *   set NEXT_PUBLIC_SUPABASE_ANON_KEY=...
 *   node scripts/verify-anon-postgrest-denied.mjs
 *
 * Exit 0 when access is denied; exit 1 when anon can read or env is incomplete.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import nextEnv from "@next/env";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
if (process.argv.includes("--load-env")) {
  nextEnv.loadEnvConfig(path.join(__dirname, ".."));
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!url || !anonKey) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY");
  process.exit(1);
}

const headers = {
  apikey: anonKey,
  Authorization: `Bearer ${anonKey}`,
  "Content-Type": "application/json",
};

async function assertDenied(label, init) {
  const res = await fetch(init.url, { ...init, headers: { ...headers, ...init.headers } });
  if (res.ok) {
    console.error(`anon ${label} succeeded (${res.status}); migration may not be applied`);
    process.exit(1);
  }
  return res.status;
}

async function main() {
  const endpoints = [
    { label: "GET flows", url: `${url}/rest/v1/flows?select=id&limit=1` },
    { label: "GET app_users", url: `${url}/rest/v1/app_users?select=id&limit=1` },
    { label: "GET client_api_keys", url: `${url}/rest/v1/client_api_keys?select=id&limit=1` },
    { label: "GET master_records", url: `${url}/rest/v1/master_records?select=id&limit=1` },
  ];
  const statuses = [];
  for (const ep of endpoints) {
    statuses.push(`${ep.label}=${await assertDenied(ep.label, { method: "GET", url: ep.url })}`);
  }

  const postFlow = await assertDenied("POST flows", {
    method: "POST",
    url: `${url}/rest/v1/flows`,
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify({
      id: "probe-should-fail",
      name: "probe",
      type: "General",
      status: "listo",
      definition: {},
    }),
  });
  statuses.push(`POST flows=${postFlow}`);

  console.log(`anon denied (${statuses.join(", ")})`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});