// Must come first: gives Next the AsyncLocalStorage it needs to fake a request below.
import "next/dist/server/node-environment-baseline";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { workAsyncStorage } from "next/dist/server/app-render/work-async-storage.external";
import { workUnitAsyncStorage } from "next/dist/server/app-render/work-unit-async-storage.external";
// The repository loads these lazily; importing them here lets the test runner transpile them.
import "../src/lib/auth/api-key-header";
import "../src/lib/auth/request-scope";
import "../src/lib/auth/session";
import { sealSessionCookieValue } from "../src/lib/auth/session-cookie";
import { RequestCookies } from "next/dist/server/web/spec-extension/cookies";
import { flowToRow, type MockFlowDefinition } from "../src/lib/db/flow-mapper";
import { getMemoryState, replaceMemoryState, type MockAppState } from "../src/lib/db/memory-full-state";
import { appendMasterAudit, getInstance, listInstances, saveAppUser, saveInstance } from "../src/lib/db/repository";
import { startInstance } from "../src/lib/engine/core";
import type { FlowInstance } from "../src/lib/engine/flow-types";
import { createSampleFlowDefinition } from "../src/lib/engine/sample-flow";
import { parseBootstrapToAppState, type BootstrapFile } from "../src/lib/mock/bootstrap";
import { assignDemoTenants } from "../src/lib/mock/demo-tenants";
import type { AppUserRow, MasterAuditRow } from "../src/lib/supabase/types";
import { withEnv } from "./with-env";

type EntityPayload = {
  id?: string;
  extendsBaseEntityId?: string | null;
  attributes?: Array<{ refEntityId?: string | null }>;
};

/** Every `source -> target` reference whose two ends belong to different clients. */
function findCrossClientRefs(state: MockAppState): string[] {
  const owners = new Map<string, string>(Object.entries(state.flowClientById));
  const rows = [
    ...state.flowTypes,
    ...state.entities,
    ...state.masterDefinitions,
    ...state.masterRecords,
    ...state.appUsers,
  ];
  for (const row of rows) owners.set(row.id, row.client_id);

  const violations: string[] = [];
  const check = (label: string, clientId: string, ref: unknown): void => {
    if (typeof ref !== "string" || !owners.has(ref)) return;
    if (owners.get(ref) !== clientId) violations.push(`${label} -> ${ref}`);
  };

  for (const flow of state.flows) {
    const clientId = state.flowClientById[flow.id];
    check(`flow ${flow.id} type`, clientId, flow.flowTypeId);
    check(`flow ${flow.id} supersedes`, clientId, flow.supersedesFlowId);
    check(`flow ${flow.id} lineage`, clientId, flow.lineageId);
  }
  for (const entity of state.entities) {
    const payload = entity.payload as EntityPayload;
    check(`entity ${entity.id} payload id`, entity.client_id, payload.id);
    check(`entity ${entity.id} base`, entity.client_id, payload.extendsBaseEntityId);
    for (const attr of payload.attributes ?? []) {
      check(`entity ${entity.id} attribute`, entity.client_id, attr.refEntityId);
    }
  }
  for (const def of state.masterDefinitions) {
    for (const id of (def.entity_ids as string[]) ?? []) check(`definition ${def.id}`, def.client_id, id);
  }
  for (const rec of state.masterRecords) {
    check(`record ${rec.id} definition`, rec.client_id, rec.definition_id);
    check(`record ${rec.id} lineage`, rec.client_id, rec.lineage_id);
    const history = (rec.history ?? []) as Array<{ values?: Record<string, unknown> }>;
    for (const values of [rec.values, ...history.map((h) => h.values)]) {
      for (const [entityId, attributes] of Object.entries(values ?? {})) {
        check(`record ${rec.id} values key`, rec.client_id, entityId);
        if (typeof attributes !== "object" || attributes === null) continue;
        for (const value of Object.values(attributes)) check(`record ${rec.id} value`, rec.client_id, value);
      }
    }
  }
  for (const audit of state.masterAudit) {
    check(`audit ${audit.id} user`, audit.client_id, audit.user_id);
    check(`audit ${audit.id} ref`, audit.client_id, audit.ref_id);
  }
  for (const inst of state.instances) {
    check(`instance ${inst.id} flow`, state.flowClientById[inst.flowId], inst.flowId);
  }
  return violations;
}

/** Runs `fn` as a request with no cookies or headers, so no client can be resolved. */
function withoutSession<T>(fn: () => Promise<T>): Promise<T> {
  const store = { forceStatic: true, route: "/test" } as unknown as Parameters<typeof workAsyncStorage.run>[0];
  return workAsyncStorage.run(store, fn);
}

async function withMemoryState(fn: () => Promise<void>): Promise<void> {
  const saved = structuredClone(getMemoryState());
  try {
    await withEnv({ NODE_ENV: "development", GESTOR_FORCE_MEMORY_DB: "1", SESSION_SECRET }, fn);
  } finally {
    replaceMemoryState(saved);
  }
}

/** Runs `fn` as a request carrying that user's signed session cookie. */
function asUser<T>(userId: string, fn: () => Promise<T>): Promise<T> {
  const cookie = sealSessionCookieValue(JSON.stringify({ id: userId }));
  const work = { route: "/test" } as unknown as Parameters<typeof workAsyncStorage.run>[0];
  const unit = {
    type: "request",
    phase: "render",
    cookies: new RequestCookies(new Headers({ cookie: `gestor_mock_session=${encodeURIComponent(cookie)}` })),
  } as unknown as Parameters<typeof workUnitAsyncStorage.run>[0];
  return workAsyncStorage.run(work, () => workUnitAsyncStorage.run(unit, fn));
}

const SESSION_SECRET = "e2e-test-session-secret-32-chars-minimum!!";

type Row = Record<string, unknown>;

/** Replaces `fetch` with an in-memory PostgREST that honours `eq` filters, so the Supabase path runs offline. */
async function withFakePostgrest(tables: Record<string, Row[]>, fn: () => Promise<void>): Promise<void> {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    const table = (tables[url.pathname.split("/").pop() ?? ""] ??= []);
    const filters = [...url.searchParams].filter(([, value]) => value.startsWith("eq."));
    const matches = table.filter((row) => filters.every(([column, value]) => String(row[column]) === value.slice(3)));
    const method = init?.method ?? "GET";
    if (method === "HEAD") return new Response(null, { headers: { "content-range": `0-0/${matches.length}` } });
    if (method === "POST") table.push(...[JSON.parse(String(init?.body))].flat());
    if (method === "PATCH") for (const row of matches) Object.assign(row, JSON.parse(String(init?.body)));
    return Response.json(method === "GET" ? matches : []);
  };
  try {
    await withEnv(
      {
        NODE_ENV: "test",
        GESTOR_FORCE_MEMORY_DB: undefined,
        NEXT_PUBLIC_SUPABASE_URL: "http://supabase.invalid",
        SUPABASE_SERVICE_ROLE_KEY: "fake-service-role",
        SESSION_SECRET,
      },
      fn,
    );
  } finally {
    globalThis.fetch = realFetch;
  }
}

const OWNERS = ["a", "b"].map((name) => ({
  clientId: `client_${name}`,
  userId: `user_${name}`,
  flow: { ...createSampleFlowDefinition(), id: `flow_${name}` } as MockFlowDefinition,
}));

/** Both clients save an instance; neither may read, list or overwrite the other's. */
async function assertInstancesStayScoped(): Promise<void> {
  const [a, b] = OWNERS;
  const instanceA: FlowInstance = { ...(await startInstance(a.flow, {})), id: "inst_a" };
  const instanceB: FlowInstance = { ...(await startInstance(b.flow, {})), id: "inst_b" };
  await asUser(a.userId, () => saveInstance(instanceA));
  await asUser(b.userId, () => saveInstance(instanceB));

  await asUser(b.userId, async () => {
    expect((await listInstances()).map((i) => i.id)).toEqual(["inst_b"]);
    expect(await getInstance("inst_a")).toBeNull();
    await expect(saveInstance(instanceA)).rejects.toThrow(/sin permiso/);
    await expect(saveInstance({ ...instanceB, id: "inst_a" })).rejects.toThrow(/another client/);
  });
  await asUser(a.userId, async () => {
    expect((await listInstances()).map((i) => [i.id, i.flowId])).toEqual([["inst_a", "flow_a"]]);
  });
}

const userRows = () =>
  OWNERS.map(({ clientId, userId }) => ({ id: userId, username: userId, client_id: clientId, active: true, login_allowed: true }));

test.describe("Client ownership (#48)", () => {
  test("UC-OWNER-INSTANCES-MEMORY — instances are saved and read only by their client", async () => {
    await withMemoryState(async () => {
      replaceMemoryState({
        ...structuredClone(getMemoryState()),
        flows: OWNERS.map((o) => o.flow),
        flowClientById: Object.fromEntries(OWNERS.map((o) => [o.flow.id, o.clientId])),
        instances: [],
        appUsers: userRows() as AppUserRow[],
      });
      await assertInstancesStayScoped();
    });
  });

  test("UC-OWNER-INSTANCES-SUPABASE — the database path stores and filters instances by client", async () => {
    const tables: Record<string, Row[]> = {
      flows: OWNERS.map((o) => ({ ...flowToRow(o.flow, new Date().toISOString(), o.clientId) })),
      app_users: userRows(),
      instances: [],
    };
    await withFakePostgrest(tables, async () => {
      await assertInstancesStayScoped();
    });
    expect(tables.instances.map((r) => [r.id, r.client_id])).toEqual([
      ["inst_a", "client_a"],
      ["inst_b", "client_b"],
    ]);
  });

  test("UC-OWNER-DEMO-TENANTS — splitting the demo data leaves no reference across clients", async () => {
    const file = path.join(process.cwd(), "..", "prototipo", "data", "environments", "testing-bootstrap.json");
    const bootstrap = JSON.parse(await readFile(file, "utf8")) as BootstrapFile;
    const state = assignDemoTenants(parseBootstrapToAppState(bootstrap));

    const flowsOfB = state.flows.filter((f) => state.flowClientById[f.id] === "client_demo_b");
    expect(flowsOfB.filter((f) => f.flowTypeId).length).toBeGreaterThan(0);
    expect(state.masterAudit.filter((a) => a.client_id === "client_demo_b").length).toBeGreaterThan(0);
    expect(findCrossClientRefs(state)).toEqual([]);
  });

  test("UC-OWNER-REQUIRED — audit and user rows without a client are refused", async () => {
    await withMemoryState(async () => {
      const before = structuredClone(getMemoryState());
      const orphanAudit = { id: "audit_orphan", at: new Date().toISOString() } as MasterAuditRow;
      const orphanUser = { id: "user_orphan", username: "orphan", password: "" } as AppUserRow;

      await expect(withoutSession(() => appendMasterAudit(orphanAudit))).rejects.toThrow(/Missing client scope/);
      await expect(saveAppUser(orphanUser)).rejects.toThrow(/Missing client scope/);
      expect(getMemoryState()).toEqual(before);
    });
  });
});
