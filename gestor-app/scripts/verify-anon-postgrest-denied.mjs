/**
 * Verifies that PostgREST denies anon SELECT/POST after migration 20251222000000_revoke_anon_data_api.
 *
 * Usage (from gestor-app/, after db push on the target project):
 *   set NEXT_PUBLIC_SUPABASE_URL=...
 *   set NEXT_PUBLIC_SUPABASE_ANON_KEY=...
 *   node scripts/verify-anon-postgrest-denied.mjs
 *
 * Exit 0 when access is denied; exit 1 when anon can read or env is incomplete.
 */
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

async function main() {
  const getRes = await fetch(`${url}/rest/v1/flows?select=id&limit=1`, { headers });
  if (getRes.ok) {
    console.error(`anon GET flows succeeded (${getRes.status}); migration may not be applied`);
    process.exit(1);
  }

  const postRes = await fetch(`${url}/rest/v1/flows`, {
    method: "POST",
    headers: { ...headers, Prefer: "return=minimal" },
    body: JSON.stringify({ id: "probe-should-fail", name: "probe", type: "General", status: "listo", definition: {} }),
  });
  if (postRes.ok) {
    console.error(`anon POST flows succeeded (${postRes.status}); migration may not be applied`);
    process.exit(1);
  }

  console.log(`anon denied (GET ${getRes.status}, POST ${postRes.status})`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});