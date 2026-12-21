import { randomBytes } from "node:crypto";
import { expect, test, type APIRequestContext } from "@playwright/test";
import { POST as importPost } from "../src/app/api/data/import/route";
import { isTestBootstrapEnabled } from "../src/lib/auth/test-bootstrap";
import { stampClient } from "../src/lib/db/client-state";
import { findForeignOwnership, importClientAppState } from "../src/lib/db/import-state";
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
