import { randomBytes } from "node:crypto";
import { expect, test, type APIRequestContext } from "@playwright/test";
import { isPasswordHash, verifyPassword } from "../src/lib/auth/password";
import { POST as importPost } from "../src/app/api/data/import/route";
import { isTestBootstrapEnabled } from "../src/lib/auth/test-bootstrap";
import { stampClient } from "../src/lib/db/client-state";
import { findForeignOwnership, importClientAppState, type DbClient } from "../src/lib/db/import-state";
import { getMemoryState, replaceMemoryState } from "../src/lib/db/memory-full-state";
import { parseBootstrapToAppState, type BootstrapFile } from "../src/lib/mock/bootstrap";
import { createSupabaseServerClient, isSupabaseConfigured } from "../src/lib/supabase/server";
import { withEnv } from "./with-env";

const CLIENT_A = "client_demo_a";
const CONFLICT = { error: "El respaldo incluye registros de otro cliente." };

function flowJson(id: string, name: string, clientId?: string): Record<string, unknown> {
  return {
    id,
    ...(clientId ? { clientId } : {}),
    type: "General",
    name,
    status: "listo",
    inputParams: [],
    nodes: [
      { id: `${id}_start`, kind: "inicio", name: "Start", usedParamIds: [] },
      { id: `${id}_end`, kind: "fin", name: "End", usedParamIds: [] },
    ],
    transitions: [{ id: `${id}_tr`, fromId: `${id}_start`, toId: `${id}_end`, condition: "siempre" }],
    screens: {},
    lineageId: id,
    version: null,
    supersedesFlowId: null,
    flowTypeId: null,
  };
}

function backup(
  main: Record<string, unknown>,
  users: Array<Record<string, unknown>> = [],
): BootstrapFile {
  return {
    entries: {
      gestor_flujos_prototipo_v3: JSON.stringify({
        flows: [],
        instances: [],
        flowTypes: [],
        entities: [],
        masterDefinitions: [],
        masterRecords: [],
        masterAuditLog: [],
        apiKeys: [],
        ...main,
      }),
      gestor_flujos_auth_users_v1: JSON.stringify({ users }),
    },
  };
}

async function login(request: APIRequestContext, username: string): Promise<void> {
  const res = await request.post("/api/auth/login", { data: { username, password: "1234" } });
  expect(res.status(), await res.text()).toBe(200);
}

async function flowNames(request: APIRequestContext): Promise<string[]> {
  const res = await request.get("/api/flows");
  expect(res.status()).toBe(200);
  return ((await res.json()) as { flows: Array<{ name: string }> }).flows.map((f) => f.name);
}

type Row = Record<string, unknown>;

/** Minimal stand-in for the Supabase query builder used by the import: select/eq/in and upsert. */
function fakeDb(tables: Record<string, Row[]>) {
  const upserts: Array<{ table: string; rows: Row[] }> = [];
  const inSizes: number[] = [];
  const select = (table: string) => {
    const filters: Array<(r: Row) => boolean> = [];
    const builder = {
      eq(column: string, value: unknown) {
        filters.push((r) => r[column] === value);
        return builder;
      },
      in(column: string, values: unknown[]) {
        inSizes.push(values.length);
        filters.push((r) => values.includes(r[column]));
        return builder;
      },
      then<R>(onOk: (v: { data: Row[]; error: null }) => R) {
        return Promise.resolve({ data: (tables[table] ?? []).filter((r) => filters.every((f) => f(r))), error: null }).then(onOk);
      },
    };
    return builder;
  };
  const db = {
    from: (table: string) => ({
      select: () => select(table),
      upsert: async (rows: Row[]) => {
        upserts.push({ table, rows });
        return { error: null };
      },
    }),
  };
  return { db: db as unknown as DbClient, upserts, inSizes };
}

function user(id: string, username: string, password?: string): Record<string, unknown> {
  return { id, username, displayName: id, password, active: true, loginAllowed: true, isSystem: false };
}

const tagged = (conflicts: Array<{ table: string; id: string }>) => conflicts.map((c) => `${c.table}:${c.id}`).sort();

async function withMemoryState<T>(fn: () => Promise<T>): Promise<T> {
  const saved = structuredClone(getMemoryState());
  try {
    return await withEnv({ NODE_ENV: "development", GESTOR_FORCE_MEMORY_DB: "1" }, fn);
  } finally {
    replaceMemoryState(saved);
  }
}

test.describe("Import security (#31)", () => {
  test.beforeAll(async ({ request }) => {
    const res = await request.post("/api/data/import", { data: { useE2eTwoClientsFixture: true } });
    expect(res.ok(), await res.text()).toBeTruthy();
  });

  test.afterAll(async ({ request }) => {
    const res = await request.post("/api/data/import", { data: { useTestingBootstrap: true } });
    expect(res.ok(), await res.text()).toBeTruthy();
  });

  test("UC-IMPORT-SEED-GATE — test data seeding is only allowed in test mode", async () => {
    await withEnv({ NODE_ENV: "production", GESTOR_FORCE_MEMORY_DB: "1" }, () =>
      expect(isTestBootstrapEnabled()).toBe(false),
    );
    await withEnv({ NODE_ENV: "development", GESTOR_FORCE_MEMORY_DB: undefined }, () =>
      expect(isTestBootstrapEnabled()).toBe(false),
    );
    await withEnv({ NODE_ENV: "development", GESTOR_FORCE_MEMORY_DB: "1" }, () =>
      expect(isTestBootstrapEnabled()).toBe(true),
    );

    const seedRequest = (body: object): Request =>
      new Request("http://localhost/api/data/import", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
    const closedEnvs = [
      { NODE_ENV: "production", GESTOR_FORCE_MEMORY_DB: "1" },
      { NODE_ENV: "development", GESTOR_FORCE_MEMORY_DB: undefined },
    ];
    for (const env of closedEnvs) {
      for (const body of [{ useTestingBootstrap: true }, { useE2eTwoClientsFixture: true }]) {
        await withEnv(env, async () => {
          const before = structuredClone(getMemoryState());
          const res = await importPost(seedRequest(body));
          expect(res.status).toBe(401);
          expect(await res.json()).toEqual({ error: "No autorizado." });
          expect(getMemoryState()).toEqual(before);
        });
      }
    }
  });

  test("UC-IMPORT-FOREIGN-FLOW — a backup with another client's flow id is rejected", async ({
    request,
  }) => {
    await login(request, "tenant_a");
    const res = await request.post("/api/data/import", {
      data: backup({ flows: [flowJson("flow_exclusive_b", "Flujo pisado por A", "client_demo_b")] }),
    });
    expect(res.status()).toBe(409);
    expect(await res.json()).toEqual(CONFLICT);
    expect(await flowNames(request)).not.toContain("Flujo exclusivo B");

    await request.post("/api/auth/logout");
    await login(request, "tenant_b");
    const namesB = await flowNames(request);
    expect(namesB).toContain("Flujo exclusivo B");
    expect(namesB).not.toContain("Flujo pisado por A");
  });

  test("UC-IMPORT-FOREIGN-PARENT — an instance pointing at another client's flow is rejected", async ({
    request,
  }) => {
    await login(request, "tenant_a");
    const res = await request.post("/api/data/import", {
      data: backup({
        instances: [{ id: "inst_hijack", flowId: "flow_exclusive_b", status: "en_curso", trace: [], steps: [] }],
      }),
    });
    expect(res.status()).toBe(409);
    expect(await res.json()).toEqual(CONFLICT);
  });

  test("UC-IMPORT-FOREIGN-USERNAME — a backup cannot take another client's username", async ({
    request,
  }) => {
    await login(request, "tenant_a");
    const res = await request.post("/api/data/import", {
      data: backup({}, [
        {
          id: "user_hijack",
          username: "tenant_b",
          displayName: "Impostor",
          password: "robada",
          active: true,
          loginAllowed: true,
          isSystem: false,
        },
      ]),
    });
    expect(res.status()).toBe(409);
    expect(await res.json()).toEqual(CONFLICT);

    await request.post("/api/auth/logout");
    await login(request, "tenant_b");
    expect(await flowNames(request)).toContain("Flujo exclusivo B");
  });

  test("UC-IMPORT-OWN-BACKUP — a client can re-import its own export", async ({ request }) => {
    await login(request, "tenant_a");
    const exported = await request.get("/api/data/export");
    expect(exported.status()).toBe(200);
    const res = await request.post("/api/data/import", { data: await exported.json() });
    expect(res.status(), await res.text()).toBe(200);

    await request.post("/api/auth/logout");
    await login(request, "tenant_a");
    const namesA = await flowNames(request);
    expect(namesA).toContain("Flujo exclusivo A");
    expect(namesA).not.toContain("Flujo exclusivo B");
  });

  test("UC-IMPORT-LEGACY-OWNER — rows without an owner count as foreign", async () => {
    await withMemoryState(async () => {
      const current = parseBootstrapToAppState(backup({ flows: [flowJson("flow_legacy", "Legado")] }));
      current.flowClientById = {};
      replaceMemoryState(current);

      const incoming = stampClient(
        parseBootstrapToAppState(backup({ flows: [flowJson("flow_legacy", "Apropiado")] })),
        CLIENT_A,
      );
      expect(await findForeignOwnership(incoming, CLIENT_A)).toEqual([{ table: "flows", id: "flow_legacy" }]);
    });
  });

  test("UC-IMPORT-MASKED-SECRETS — masked tokens and missing passwords keep the real values", async () => {
    await withMemoryState(async () => {
      const privateToken = `gf_private_${randomBytes(8).toString("hex")}`;
      const current = parseBootstrapToAppState(
        backup(
          { apiKeys: [{ id: "key_private", clientId: CLIENT_A, name: "Privada", token: privateToken }] },
          [
            {
              id: "user_a",
              username: "user_a",
              displayName: "A",
              password: "secreta",
              active: true,
              loginAllowed: true,
              isSystem: false,
              clientId: CLIENT_A,
            },
          ],
        ),
      );
      replaceMemoryState(current);

      const incoming = stampClient(
        parseBootstrapToAppState(
          backup(
            {
              apiKeys: [
                { id: "key_private", clientId: CLIENT_A, name: "Renombrada", token: "***" },
                { id: "key_unknown", clientId: CLIENT_A, name: "Sin token real", token: "***" },
              ],
            },
            [
              {
                id: "user_a",
                username: "user_a",
                displayName: "A renombrado",
                active: true,
                loginAllowed: true,
                isSystem: false,
              },
            ],
          ),
        ),
        CLIENT_A,
      );
      expect(await findForeignOwnership(incoming, CLIENT_A)).toEqual([]);
      await importClientAppState(incoming, CLIENT_A);

      const state = getMemoryState();
      expect(state.apiKeys.map((k) => [k.id, k.name, k.token])).toEqual([
        ["key_private", "Renombrada", privateToken],
      ]);
      expect(state.appUsers.map((u) => [u.id, u.display_name, u.password])).toEqual([
        ["user_a", "A renombrado", "secreta"],
      ]);
    });
  });

  test("UC-IMPORT-SUPABASE-FOREIGN — the Supabase path rejects foreign and duplicated rows without writing", async () => {
    const fake = fakeDb({
      flows: [
        { id: "flow_b", client_id: "client_demo_b" },
        { id: "flow_b2", client_id: "client_demo_b" },
      ],
      instances: [{ id: "inst_b", flow_id: "flow_b", client_id: "client_demo_b" }],
      app_users: [{ id: "user_b", client_id: "client_demo_b", username: "tenant_b" }],
      client_api_keys: [{ id: "key_b", client_id: "client_demo_b", token: "gf_token_b" }],
    });
    const incoming = stampClient(
      parseBootstrapToAppState(
        backup(
          {
            flows: [flowJson("flow_b2", "Pisado"), flowJson("flow_a_new", "Nuevo")],
            instances: [
              { id: "inst_b", flowId: "flow_a_new", status: "en_curso", trace: [], steps: [] },
              { id: "inst_hijack", flowId: "flow_b", status: "en_curso", trace: [], steps: [] },
            ],
            apiKeys: [
              { id: "key_hijack", clientId: CLIENT_A, name: "Robada", token: "gf_token_b" },
              { id: "key_dup1", clientId: CLIENT_A, name: "Dup 1", token: "gf_token_dup" },
              { id: "key_dup2", clientId: CLIENT_A, name: "Dup 2", token: "gf_token_dup" },
            ],
          },
          [user("user_hijack", "tenant_b", "x"), user("user_dup1", "dup", "x"), user("user_dup2", "dup", "x")],
        ),
      ),
      CLIENT_A,
    );

    expect(tagged(await findForeignOwnership(incoming, CLIENT_A, fake.db))).toEqual([
      "app_users:user_dup1",
      "app_users:user_dup2",
      "app_users:user_hijack",
      "client_api_keys:key_dup1",
      "client_api_keys:key_dup2",
      "client_api_keys:key_hijack",
      "flows:flow_b2",
      "instances:inst_b",
      "instances:inst_hijack",
    ]);
    expect(fake.upserts).toEqual([]);
  });

  test("UC-IMPORT-SUPABASE-CLEAN — a clean slice upserts only tenant tables and keeps own secrets", async () => {
    await withMemoryState(async () => {
      const privateToken = `gf_private_${randomBytes(8).toString("hex")}`;
      const fake = fakeDb({
        flows: [{ id: "flow_own", client_id: CLIENT_A }],
        client_api_keys: [{ id: "key_own", client_id: CLIENT_A, token: privateToken }],
        app_users: [{ id: "user_own", client_id: CLIENT_A, username: "own_user", password: "secreta" }],
      });
      const bulkFlows = Array.from({ length: 120 }, (_, i) => flowJson(`flow_bulk_${i}`, `Masivo ${i}`));
      const incoming = stampClient(
        parseBootstrapToAppState(
          backup(
            {
              flows: [flowJson("flow_own", "Propio"), ...bulkFlows],
              instances: [{ id: "inst_own", flowId: "flow_own", status: "en_curso", trace: [], steps: [] }],
              apiKeys: [
                { id: "key_own", clientId: CLIENT_A, name: "Propia", token: "***" },
                { id: "key_missing", clientId: CLIENT_A, name: "Sin valor", token: "***" },
              ],
            },
            [user("user_own", "own_user")],
          ),
        ),
        CLIENT_A,
      );

      expect(await findForeignOwnership(incoming, CLIENT_A, fake.db)).toEqual([]);
      const result = await importClientAppState(incoming, CLIENT_A, fake.db);

      expect(Math.max(...fake.inSizes)).toBeLessThanOrEqual(100);
      expect(fake.upserts.map((u) => u.table).sort()).toEqual(["app_users", "client_api_keys", "flows", "instances"]);
      const rowsOf = (table: string) => fake.upserts.find((u) => u.table === table)?.rows ?? [];
      expect(rowsOf("flows")).toHaveLength(121);
      expect(rowsOf("instances").map((r) => [r.id, r.client_id])).toEqual([["inst_own", CLIENT_A]]);
      expect(rowsOf("client_api_keys").map((r) => [r.id, r.token])).toEqual([["key_own", privateToken]]);
      const userRows = rowsOf("app_users");
      expect(userRows).toHaveLength(1);
      expect(userRows[0].id).toBe("user_own");
      expect(isPasswordHash(String(userRows[0].password))).toBe(true);
      expect(await verifyPassword("secreta", String(userRows[0].password))).toBe(true);
      expect(result.imported.flows).toHaveLength(121);
      expect(result.dropped).toEqual({ apiKeys: 1, appUsers: 0 });
    });
  });

  test("UC-IMPORT-MEMORY-UPSERT — memory import keeps own rows missing from the backup", async () => {
    await withMemoryState(async () => {
      const current = parseBootstrapToAppState(
        backup({
          flows: [flowJson("flow_keep", "Conservado"), flowJson("flow_other", "De B")],
          instances: [{ id: "inst_keep", flowId: "flow_keep", status: "en_curso", trace: [], steps: [] }],
        }),
      );
      current.flowClientById = { flow_keep: CLIENT_A, flow_other: "client_demo_b" };
      replaceMemoryState(current);

      const incoming = stampClient(parseBootstrapToAppState(backup({ flows: [flowJson("flow_new", "Nuevo")] })), CLIENT_A);
      expect(await findForeignOwnership(incoming, CLIENT_A)).toEqual([]);
      await importClientAppState(incoming, CLIENT_A);

      const state = getMemoryState();
      expect(state.flows.map((f) => [f.id, state.flowClientById[f.id]])).toEqual([
        ["flow_keep", CLIENT_A],
        ["flow_other", "client_demo_b"],
        ["flow_new", CLIENT_A],
      ]);
      expect(state.instances.map((i) => i.id)).toEqual(["inst_keep"]);
    });
  });

  test("UC-IMPORT-MEMORY-FORCED — the test flag never reaches a configured Supabase", async () => {
    await withEnv(
      {
        GESTOR_FORCE_MEMORY_DB: "1",
        NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
        SUPABASE_SERVICE_ROLE_KEY: "fake-service-role",
      },
      () => {
        expect(isSupabaseConfigured()).toBe(false);
        expect(createSupabaseServerClient()).toBeNull();
      },
    );
  });
});
