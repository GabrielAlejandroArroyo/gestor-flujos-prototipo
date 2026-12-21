import { CLIENT_DEFAULT_ID, CLIENT_DEMO_A_ID, CLIENT_DEMO_B_ID } from "@/lib/auth/client-ids";
import { areDemoApiKeysEnabled, DEMO_API_KEY_ROWS } from "@/lib/auth/demo-api-keys";
import type { MockAppState } from "@/lib/db/memory-full-state";
import type { MockFlowDefinition } from "@/lib/db/flow-mapper";
import { createId } from "@/lib/ids";
import type { ClientRow } from "@/lib/supabase/types";

const CLIENT_B_USERNAMES = new Set(["mateo", "bruno", "clara"]);

function nowIso(): string {
  return new Date().toISOString();
}

export function ensureKnownClients(state: MockAppState): void {
  if (!state.apiKeys) state.apiKeys = [];
  const ts = nowIso();
  const existing = new Set(state.clients.map((c) => c.id));
  const required: ClientRow[] = [
    {
      id: CLIENT_DEFAULT_ID,
      name: "Cliente por defecto",
      slug: "default",
      created_at: ts,
      updated_at: ts,
    },
    {
      id: CLIENT_DEMO_A_ID,
      name: "Cliente demo A",
      slug: "demo-a",
      created_at: ts,
      updated_at: ts,
    },
    {
      id: CLIENT_DEMO_B_ID,
      name: "Cliente demo B",
      slug: "demo-b",
      created_at: ts,
      updated_at: ts,
    },
  ];
  for (const row of required) {
    if (!existing.has(row.id)) state.clients.push(row);
  }
}

function clientForUsername(username: string): string {
  const key = username.trim().toLocaleLowerCase("es");
  return CLIENT_B_USERNAMES.has(key) ? CLIENT_DEMO_B_ID : CLIENT_DEMO_A_ID;
}

function remapIds<T extends string>(
  ids: T[],
  idMap: Map<string, string>,
): T[] {
  return ids.map((id) => (idMap.get(id) ?? id) as T);
}

/**
 * Splits the shared testing bootstrap into two demo tenants without editing prototipo files.
 */
function ensureDemoApiKeys(state: MockAppState): void {
  if (!areDemoApiKeysEnabled()) return;
  const ts = nowIso();
  if (!state.apiKeys) state.apiKeys = [];
  const existingTokens = new Set(state.apiKeys.map((k) => k.token));
  for (const demo of DEMO_API_KEY_ROWS) {
    if (existingTokens.has(demo.token)) continue;
    state.apiKeys.push({
      id: demo.id,
      client_id: demo.client_id,
      name: demo.name,
      token: demo.token,
      active: demo.active,
      created_at: ts,
      updated_at: ts,
    });
  }
}

export function assignDemoTenants(state: MockAppState): MockAppState {
  ensureKnownClients(state);
  ensureDemoApiKeys(state);
  const ts = nowIso();

  for (const user of state.appUsers) {
    user.client_id = clientForUsername(user.username);
    user.updated_at = ts;
  }

  const idMap = new Map<string, string>();
  for (const flow of state.flows) {
    state.flowClientById[flow.id] = CLIENT_DEMO_A_ID;
  }
  for (const ft of state.flowTypes) ft.client_id = CLIENT_DEMO_A_ID;
  for (const ent of state.entities) ent.client_id = CLIENT_DEMO_A_ID;
  for (const def of state.masterDefinitions) def.client_id = CLIENT_DEMO_A_ID;
  for (const rec of state.masterRecords) rec.client_id = CLIENT_DEMO_A_ID;
  for (const audit of state.masterAudit) audit.client_id = CLIENT_DEMO_A_ID;

  const cloneSuffix = "_tenant_b";
  const cloneFlow = (flow: MockFlowDefinition): MockFlowDefinition => {
    const newId = createId("flow");
    idMap.set(flow.id, newId);
    const cloned: MockFlowDefinition = {
      ...structuredClone(flow),
      id: newId,
      lineageId: newId,
      name: `${flow.name} (B)`,
    };
    state.flows.push(cloned);
    state.flowClientById[newId] = CLIENT_DEMO_B_ID;
    return cloned;
  };

  const flowsToClone = [...state.flows.filter((f) => state.flowClientById[f.id] === CLIENT_DEMO_A_ID)];
  for (const flow of flowsToClone) cloneFlow(flow);

  const cloneSimple = <T extends { id: string; client_id: string }>(
    items: T[],
    patch: (item: T, newId: string) => T,
  ): void => {
    const originals = [...items];
    for (const item of originals) {
      if (item.client_id !== CLIENT_DEMO_A_ID) continue;
      const newId = createId(item.id.split("_")[0] ?? "id");
      idMap.set(item.id, newId);
      items.push(patch({ ...structuredClone(item) }, newId));
      const created = items[items.length - 1];
      created.client_id = CLIENT_DEMO_B_ID;
    }
  };

  cloneSimple(state.flowTypes, (row, newId) => ({ ...row, id: newId, updated_at: ts }));
  cloneSimple(state.entities, (row, newId) => ({ ...row, id: newId, updated_at: ts }));
  cloneSimple(state.masterDefinitions, (row, newId) => ({
    ...row,
    id: newId,
    entity_ids: remapIds((row.entity_ids as string[]) ?? [], idMap),
    updated_at: ts,
  }));
  cloneSimple(state.masterRecords, (row, newId) => ({
    ...row,
    id: newId,
    definition_id: idMap.get(row.definition_id) ?? row.definition_id,
    updated_at: ts,
  }));
  cloneSimple(state.masterAudit, (row, newId) => ({
    ...row,
    id: newId,
    ref_id: row.ref_id ? (idMap.get(row.ref_id) ?? row.ref_id) : null,
    created_at: ts,
  }));

  return state;
}

export function ensureDefaultClientOnState(state: MockAppState): MockAppState {
  ensureKnownClients(state);
  if (!state.apiKeys) state.apiKeys = [];
  const ts = nowIso();
  for (const user of state.appUsers) {
    if (!user.client_id) user.client_id = CLIENT_DEFAULT_ID;
  }
  for (const flow of state.flows) {
    if (!state.flowClientById[flow.id]) state.flowClientById[flow.id] = CLIENT_DEFAULT_ID;
  }
  for (const ft of state.flowTypes) {
    if (!ft.client_id) ft.client_id = CLIENT_DEFAULT_ID;
  }
  for (const ent of state.entities) {
    if (!ent.client_id) ent.client_id = CLIENT_DEFAULT_ID;
  }
  for (const def of state.masterDefinitions) {
    if (!def.client_id) def.client_id = CLIENT_DEFAULT_ID;
  }
  for (const rec of state.masterRecords) {
    if (!rec.client_id) rec.client_id = CLIENT_DEFAULT_ID;
  }
  for (const audit of state.masterAudit) {
    if (!audit.client_id) audit.client_id = CLIENT_DEFAULT_ID;
  }
  for (const c of state.clients) {
    c.updated_at = ts;
  }
  return state;
}