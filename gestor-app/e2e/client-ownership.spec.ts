// Must come first: gives Next the AsyncLocalStorage it needs to fake a request below.
import "next/dist/server/node-environment-baseline";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { workAsyncStorage } from "next/dist/server/app-render/work-async-storage.external";
// The repository loads these lazily; importing them here lets the test runner transpile them.
import "../src/lib/auth/api-key-header";
import "../src/lib/auth/request-scope";
import "../src/lib/auth/session";
import { getMemoryState, replaceMemoryState, type MockAppState } from "../src/lib/db/memory-full-state";
import { appendMasterAudit, saveAppUser } from "../src/lib/db/repository";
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
    await withEnv({ NODE_ENV: "development", GESTOR_FORCE_MEMORY_DB: "1" }, fn);
  } finally {
    replaceMemoryState(saved);
  }
}

test.describe("Client ownership (#48)", () => {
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
