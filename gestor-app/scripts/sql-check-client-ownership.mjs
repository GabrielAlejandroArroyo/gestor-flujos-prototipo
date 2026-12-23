// Runs every repo migration on a throwaway in-memory Postgres (PGlite) and checks the #48 ones.
// Usage: npm run test:sql. It never connects to a real database.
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
await db.exec(`
  create schema if not exists auth;
  create or replace function auth.jwt() returns jsonb language sql stable as $$
    select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb);
  $$;
`);
const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
const schema = "20251224000000_instances_client_id.sql";
const repair = "20251224000100_repair_cross_client_refs.sql";
for (const f of files.filter((f) => f < schema)) await db.exec(sql(f));

await db.exec(`
  insert into clients (id, name, slug) values ('a', 'A', 'a'), ('b', 'B', 'b');
  insert into flow_types (id, name, client_id, created_at) values
    ('t_a', 'Compras', 'a', '2026-01-01'),
    ('t_b_new', 'Compras', 'b', '2026-03-01'),
    ('t_b_old', 'Compras', 'b', '2026-02-01'),
    ('t_a_only', 'Legal', 'a', '2026-01-01');
  insert into flows (id, name, definition, client_id, flow_type_id, supersedes_flow_id) values
    ('f_a', 'A', '{}', 'a', 't_a', null),
    ('f_b1', 'B1', '{"flowTypeId":"t_a","supersedesFlowId":"f_a"}', 'b', 't_a', 'f_a'),
    ('f_b2', 'B2', '{"flowTypeId":"t_a_only"}', 'b', 't_a_only', null),
    ('f_b3', 'B3', '{"flowTypeId":"t_a_only"}', 'b', null, null),
    ('f_b4', 'B4', '{"supersedesFlowId":"f_b1"}', 'b', 't_b_new', 'f_b1');
  insert into instances (id, flow_id, flow_snapshot) values ('i_a', 'f_a', '{}'), ('i_b', 'f_b1', '{}');
  insert into master_definitions (id, name, client_id) values ('d_a', 'D', 'a'), ('d_b', 'D', 'b');
  insert into master_records (id, definition_id, lineage_id, client_id) values
    ('r_a', 'd_a', 'r_a', 'a'), ('r_b2', 'd_b', 'r_a', 'b'), ('r_b1', 'd_b', 'r_a', 'b'), ('r_b3', 'd_b', 'r_b3', 'b');
  insert into app_users (id, username, display_name, client_id) values ('u_a', 'ua', 'UA', 'a'), ('u_b', 'ub', 'UB', 'b');
  insert into master_audit (id, at, user_id, user_label, area, action, client_id) values
    ('m1', now(), 'u_a', 'UA', 'x', 'y', 'b'), ('m2', now(), 'u_b', 'UB', 'x', 'y', 'b');
`);

// Client b holds copies whose payload still names client a's rows; e_b_base2 is a newer duplicate of e_b_base.
const entity = (id, client, createdAt, payload) =>
  db.query("insert into entities (id, client_id, created_at, payload) values ($1, $2, $3, $4)", [id, client, createdAt, JSON.stringify(payload)]);
const childPayload = (id, base) => ({
  id,
  name: "Child",
  extendsBaseEntityId: base,
  attributes: [{ name: "first", refEntityId: "e_a_base" }, { name: "plain" }, { name: "last", refEntityId: null }],
});
await entity("e_a_base", "a", "2026-01-01", { id: "e_a_base", extendsBaseEntityId: null, attributes: [] });
await entity("e_a_child", "a", "2026-01-02", childPayload("e_a_child", "e_a_base"));
await entity("e_b_base2", "b", "2026-03-01", { id: "e_a_base" });
await entity("e_b_base", "b", "2026-02-01", { id: "e_a_base" });
await entity("e_b_child", "b", "2026-02-02", childPayload("e_a_child", "e_a_base"));
await entity("e_b_own", "b", "2026-02-03", childPayload("e_b_own", "e_b_base2"));

// Record values are keyed by entity id. Client b's definition lists the NEWER copy (e_b_base2) and e_b_child,
// so keys must follow the definition, not the oldest copy. Reference values follow the attribute's refEntityId.
await db.exec(`
  insert into master_definitions (id, name, client_id, entity_ids) values
    ('dv_a', 'V', 'a', '["e_a_base","e_a_child"]'), ('dv_b', 'V', 'b', '["e_b_base2","e_b_child"]');
`);
const record = (id, definition, client, values, history = []) =>
  db.query(
    "insert into master_records (id, definition_id, lineage_id, client_id, values, history) values ($1, $2, $1, $3, $4, $5)",
    [id, definition, client, JSON.stringify(values), JSON.stringify(history)],
  );
const bValues = { e_a_base: { code: "B1" }, e_a_child: { client: "e_a_base", n: 3, flag: false }, nombre: "flat" };
await record("v_a", "dv_a", "a", { e_a_base: { code: "A1" }, e_a_child: { client: "e_a_base" } });
await record("v_b", "dv_b", "b", bValues, [{ version: 2, values: bValues }, { version: 1 }]);
// An own key already present is never overwritten by a renamed one.
await record("v_clash", "dv_b", "b", { e_a_base: { code: "old" }, e_b_base2: { code: "own" } });

await db.exec(sql(schema));
await db.exec(sql(repair));

const snapshot = async () => ({
  types: await rows("select id, name, client_id from flow_types order by id"),
  flows: await rows(
    "select id, flow_type_id, supersedes_flow_id, definition->>'flowTypeId' as def_type, definition->>'supersedesFlowId' as def_sup from flows order by id",
  ),
  records: await rows("select id, lineage_id from master_records where id like 'r\\_%' order by id"),
  values: await rows("select id, values, history from master_records where id like 'v\\_%' order by id"),
  audit: await rows("select id, user_id, user_label from master_audit order by id"),
  instances: await rows("select id, client_id from instances order by id"),
  entities: await rows("select id, payload from entities order by id"),
});
const after = await snapshot();

assert.deepEqual(after.instances, [{ id: "i_a", client_id: "a" }, { id: "i_b", client_id: "b" }]);
assert.deepEqual(after.types.map((t) => t.id), ["t_a", "t_a_only", "t_a_only_b", "t_b_new", "t_b_old"]);
assert.deepEqual(
  after.flows.map((f) => [f.id, f.flow_type_id, f.supersedes_flow_id, f.def_type, f.def_sup]),
  [
    ["f_a", "t_a", null, null, null],
    ["f_b1", "t_b_old", null, "t_b_old", null],
    ["f_b2", "t_a_only_b", null, "t_a_only_b", null],
    ["f_b3", null, null, "t_a_only_b", null],
    ["f_b4", "t_b_new", "f_b1", null, "f_b1"],
  ],
);
assert.deepEqual(after.records.map((r) => [r.id, r.lineage_id]), [["r_a", "r_a"], ["r_b1", "r_b1"], ["r_b2", "r_b1"], ["r_b3", "r_b3"]]);
assert.deepEqual(after.audit, [{ id: "m1", user_id: null, user_label: "UA" }, { id: "m2", user_id: "u_b", user_label: "UB" }]);
assert.deepEqual(
  after.entities.map(({ id, payload }) => [id, payload.id, payload.extendsBaseEntityId, payload.attributes?.map((a) => a.refEntityId)]),
  [
    ["e_a_base", "e_a_base", null, []],
    ["e_a_child", "e_a_child", "e_a_base", ["e_a_base", undefined, null]],
    ["e_b_base", "e_b_base", undefined, undefined],
    ["e_b_base2", "e_b_base2", undefined, undefined],
    ["e_b_child", "e_b_child", "e_b_base", ["e_b_base", undefined, null]],
    ["e_b_own", "e_b_own", "e_b_base2", ["e_b_base", undefined, null]],
  ],
);
assert.deepEqual(after.entities[4].payload.attributes.map((a) => a.name), ["first", "plain", "last"]);
console.log("PASS schema backfill and repair");

const repairedB = { e_b_base2: { code: "B1" }, e_b_child: { client: "e_b_base", n: 3, flag: false }, nombre: "flat" };
assert.deepEqual(after.values, [
  { id: "v_a", values: { e_a_base: { code: "A1" }, e_a_child: { client: "e_a_base" } }, history: [] },
  { id: "v_b", values: repairedB, history: [{ version: 2, values: repairedB }, { version: 1 }] },
  { id: "v_clash", values: { e_a_base: { code: "old" }, e_b_base2: { code: "own" } }, history: [] },
]);
console.log("PASS record values follow the definition's entities");

await db.exec(sql(repair));
assert.deepEqual(await snapshot(), after);
console.log("PASS repair rerun changes nothing");

const insert = (id, flow, client) =>
  db.query("insert into instances (id, flow_id, flow_snapshot, client_id) values ($1, $2, '{}', $3)", [id, flow, client]);
await assert.rejects(insert("i_null", "f_a", null), /null value in column "client_id"/);
console.log("PASS instance without client rejected");
await assert.rejects(insert("i_mixed", "f_a", "b"), /instances_flow_client_fkey/);
console.log("PASS instance of another client's flow rejected");
await insert("i_ok", "f_a", "a");
console.log("PASS matching instance accepted");
console.log((await rows("select version()"))[0].version);
