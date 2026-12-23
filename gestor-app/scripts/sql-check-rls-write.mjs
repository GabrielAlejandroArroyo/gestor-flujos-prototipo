// Issue #50: RLS write policies block cross-tenant INSERT/UPDATE/DELETE.
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";

const dir = fileURLToPath(new URL("../supabase/migrations/", import.meta.url));
const db = new PGlite();
const sql = (name) => readFileSync(path.join(dir, name), "utf8");

await db.exec("create role anon; create role authenticated; create role service_role;");
await db.exec("create role gestor_writer;");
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

await db.exec(`
  grant usage on schema public to gestor_writer;
  grant usage on schema auth to gestor_writer;
  grant execute on function auth.jwt() to gestor_writer;
  grant execute on function public.gestor_jwt_client_id() to gestor_writer;
  grant select, insert, update, delete on all tables in schema public to gestor_writer;
`);

async function withTenant(clientId, run) {
  const claims = JSON.stringify({ client_id: clientId });
  await db.exec("begin;");
  await db.exec("set local role gestor_writer;");
  await db.exec(
    `select set_config('request.jwt.claims', '${claims}', true), set_config('gestor.client_id', '${clientId}', true);`,
  );
  try {
    return await run(db);
  } finally {
    await db.exec("rollback;");
  }
}

let crossUpdate = -1;
await withTenant("a", async (conn) => {
  const res = await conn.query("update flows set name = 'hacked' where id = 'f_b'");
  crossUpdate = res.affectedRows ?? res.rowCount ?? 0;
});
assert.equal(crossUpdate, 0, "tenant A must not update tenant B flow");

let ownName = "";
await withTenant("a", async (conn) => {
  const res = await conn.query(
    "update flows set name = 'Flow A ok' where id = 'f_a' returning name",
  );
  ownName = res.rows[0]?.name ?? "";
});
assert.equal(ownName, "Flow A ok", "tenant A can update own flow within transaction");

let crossInsertOk = true;
await withTenant("a", async (conn) => {
  try {
    await conn.query(
      "insert into flows (id, name, definition, client_id, status) values ('f_x', 'X', '{}', 'b', 'borrador')",
    );
  } catch {
    crossInsertOk = false;
  }
});
assert.equal(crossInsertOk, false, "tenant A must not insert a row for tenant B");

let crossDelete = -1;
await withTenant("a", async (conn) => {
  const res = await conn.query("delete from flows where id = 'f_b'");
  crossDelete = res.affectedRows ?? res.rowCount ?? 0;
});
assert.equal(crossDelete, 0, "tenant A must not delete tenant B flow");

console.log("PASS RLS tenant write blocks cross-tenant DML");