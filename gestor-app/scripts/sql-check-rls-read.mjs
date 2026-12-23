// Issue #49: RLS read policies isolate tenants when JWT carries client_id.
// Usage: npm run test:sql (invoked after ownership checks).
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";

const dir = fileURLToPath(new URL("../supabase/migrations/", import.meta.url));
const db = new PGlite();
const sql = (name) => readFileSync(path.join(dir, name), "utf8");
const rows = async (q) => (await db.query(q)).rows;

await db.exec("create role anon; create role authenticated; create role service_role;");
await db.exec("create role gestor_reader;");
await db.exec(`
  create schema if not exists auth;
  create or replace function auth.jwt() returns jsonb language sql stable as $$
    select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb);
  $$;
`);

for (const f of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
  await db.exec(sql(f));
}

await db.exec(`
  insert into clients (id, name, slug) values ('a', 'A', 'a'), ('b', 'B', 'b');
  insert into flows (id, name, definition, client_id, status) values
    ('f_a', 'Flow A', '{}', 'a', 'borrador'),
    ('f_b', 'Flow B', '{}', 'b', 'borrador');
`);
const seeded = await db.query("select count(*)::int as n from flows");
assert.equal(seeded.rows[0].n, 2, "expected two seeded flows before RLS test");

await db.exec(`
  grant usage on schema public to gestor_reader;
  grant usage on schema auth to gestor_reader;
  grant execute on function auth.jwt() to gestor_reader;
  grant execute on function public.gestor_jwt_client_id() to gestor_reader;
  grant select on all tables in schema public to gestor_reader;
`);

async function selectFlowsAsClient(clientId) {
  const claims = JSON.stringify({ client_id: clientId });
  await db.exec("begin;");
  await db.exec("set local role gestor_reader;");
  await db.exec(
    `select set_config('request.jwt.claims', '${claims}', true), set_config('gestor.client_id', '${clientId}', true);`,
  );
  const tenantRow = await db.query("select public.gestor_jwt_client_id() as tenant");
  assert.equal(
    tenantRow.rows[0]?.tenant,
    clientId || null,
    "tenant id must stay set within the same transaction",
  );
  const result = await db.query("select id from flows order by id");
  await db.exec("rollback;");
  return result.rows.map((r) => r.id);
}

const asA = await selectFlowsAsClient("a");
assert.deepEqual(asA, ["f_a"], "tenant A must not see tenant B flows via RLS");

const asB = await selectFlowsAsClient("b");
assert.deepEqual(asB, ["f_b"], "tenant B must not see tenant A flows via RLS");

const none = await selectFlowsAsClient("");
assert.deepEqual(none, [], "missing client_id in JWT must not return rows");

console.log("PASS RLS tenant read isolates flows by JWT client_id");