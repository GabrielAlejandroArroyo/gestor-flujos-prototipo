import type { FlowDefinition, FlowInstance } from "@/lib/engine/flow-types";
import { createSampleFlowDefinition } from "@/lib/engine/sample-flow";
import { createVersionDraft, publishFlow } from "@/lib/flow-lifecycle";
import { validateFlow } from "@/lib/flow-validation";
import { createSupabaseServerClient, isSupabaseConfigured } from "@/lib/supabase/server";
import type {
  AppUserRow,
  ClientApiKeyRow,
  EntityRow,
  FlowRow,
  FlowTypeRow,
  InstanceRow,
  MasterAuditRow,
  MasterDefinitionRow,
  MasterRecordRow,
} from "@/lib/supabase/types";
import { flowToRow, rowToFlowDefinition, type MockFlowDefinition } from "./flow-mapper";
import { CLIENT_DEFAULT_ID } from "@/lib/auth/client-ids";
import {
  areDemoApiKeysEnabled,
  isDemoApiKeyId,
  isDemoApiKeyToken,
} from "@/lib/auth/demo-api-keys";
import type { MockAppState } from "./memory-full-state";
import {
  getFlowClientId,
  getMemoryState,
  setFlowClientId,
} from "./memory-full-state";
import { sliceAppStateForClient } from "./client-state";
import { instanceToRow, rowToInstance } from "./instance-mapper";
import {
  memoryGetFlowById,
  memoryGetInstance,
  memoryListInstances,
  memoryListReadyFlows,
  memorySaveInstance,
} from "./memory-store";

export interface FlowListFilter {
  status?: string;
  q?: string;
  flowTypeId?: string;
  readyOnly?: boolean;
}

async function resolveScopedClientId(): Promise<string | null> {
  const { getRequestScopedClientId } = await import("@/lib/auth/request-scope");
  const fromRequest = getRequestScopedClientId();
  if (fromRequest) return fromRequest;

  // Resolve Bearer / X-Api-Key from the current request headers (App Router).
  // Keeps tenant filters correct even if enterClientScope did not stick.
  try {
    const { headers } = await import("next/headers");
    const { extractApiKeyFromHeaders } = await import("@/lib/auth/api-key-header");
    const token = extractApiKeyFromHeaders(await headers());
    if (token) {
      const key = await findActiveApiKeyByToken(token);
      if (key?.client_id) return key.client_id;
    }
  } catch {
    // Outside a request context (e.g. scripts) — fall through to session.
  }

  const { getSessionAppUser } = await import("@/lib/auth/session");
  const user = await getSessionAppUser();
  return user?.client_id ?? null;
}

function rejectDemoKeyWhenDisabled(row: ClientApiKeyRow | null): ClientApiKeyRow | null {
  if (!row || areDemoApiKeysEnabled()) return row;
  if (isDemoApiKeyId(row.id) || isDemoApiKeyToken(row.token)) return null;
  return row;
}

export async function findActiveApiKeyByToken(token: string): Promise<ClientApiKeyRow | null> {
  const trimmed = token.trim();
  if (!trimmed) return null;
  if (!areDemoApiKeysEnabled() && isDemoApiKeyToken(trimmed)) return null;

  const client = isSupabaseConfigured() ? createSupabaseServerClient() : null;
  if (!client) {
    const key = (getMemoryState().apiKeys ?? []).find((k) => k.token === trimmed && k.active);
    return rejectDemoKeyWhenDisabled(key ?? null);
  }

  const { data, error } = await client
    .from("client_api_keys")
    .select("*")
    .eq("token", trimmed)
    .eq("active", true)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return rejectDemoKeyWhenDisabled((data as ClientApiKeyRow | null) ?? null);
}

export class CrossTenantWriteError extends Error {
  constructor() {
    super("Resource belongs to another client.");
    this.name = "CrossTenantWriteError";
  }
}

function assertSameClient(
  existingClientId: string | undefined,
  sessionClientId: string | null,
): void {
  if (!sessionClientId || !existingClientId) return;
  if (existingClientId !== sessionClientId) throw new CrossTenantWriteError();
}

function auditBelongsToClientMemory(row: MasterAuditRow, clientId: string): boolean {
  if (row.client_id) return row.client_id === clientId;
  const state = getMemoryState();
  if (row.user_id && state.appUsers.some((u) => u.id === row.user_id && u.client_id === clientId)) {
    return true;
  }
  if (!row.ref_id) return false;
  return (
    state.masterDefinitions.some((d) => d.id === row.ref_id && d.client_id === clientId) ||
    state.masterRecords.some((r) => r.id === row.ref_id && r.client_id === clientId) ||
    state.entities.some((e) => e.id === row.ref_id && e.client_id === clientId) ||
    state.flowTypes.some((ft) => ft.id === row.ref_id && ft.client_id === clientId)
  );
}

async function filterMasterAuditByClient(
  rows: MasterAuditRow[],
  clientId: string,
): Promise<MasterAuditRow[]> {
  const withClientId = rows.filter((a) => Boolean(a.client_id));
  if (withClientId.length === rows.length) {
    return rows.filter((a) => a.client_id === clientId);
  }

  if (!isSupabaseConfigured()) {
    return rows.filter((a) => auditBelongsToClientMemory(a, clientId));
  }

  const client = createSupabaseServerClient();
  if (!client) return rows.filter((a) => auditBelongsToClientMemory(a, clientId));

  const scoped = rows.filter((a) => a.client_id === clientId);
  const legacy = rows.filter((a) => !a.client_id);
  if (legacy.length === 0) return scoped;

  const [usersRes, defsRes, recsRes, entsRes, typesRes] = await Promise.all([
    client.from("app_users").select("id").eq("client_id", clientId),
    client.from("master_definitions").select("id").eq("client_id", clientId),
    client.from("master_records").select("id").eq("client_id", clientId),
    client.from("entities").select("id").eq("client_id", clientId),
    client.from("flow_types").select("id").eq("client_id", clientId),
  ]);
  if (usersRes.error) throw new Error(usersRes.error.message);
  const userIds = new Set(((usersRes.data ?? []) as { id: string }[]).map((r) => r.id));
  const refIds = new Set(
    [
      ...(defsRes.data ?? []),
      ...(recsRes.data ?? []),
      ...(entsRes.data ?? []),
      ...(typesRes.data ?? []),
    ].map((r) => (r as { id: string }).id),
  );
  const legacyScoped = legacy.filter(
    (a) =>
      (a.user_id != null && userIds.has(a.user_id)) ||
      (a.ref_id != null && refIds.has(a.ref_id)),
  );
  return [...scoped, ...legacyScoped].sort(
    (a, b) => new Date(b.at).getTime() - new Date(a.at).getTime(),
  );
}

async function ensureSupabaseSeed(
  client: NonNullable<ReturnType<typeof createSupabaseServerClient>>,
): Promise<void> {
  const { count, error } = await client.from("flows").select("*", { count: "exact", head: true });
  if (error) throw new Error(error.message);
  if ((count ?? 0) > 0) return;

  const def = createSampleFlowDefinition() as MockFlowDefinition;
  const now = new Date().toISOString();
  const row = flowToRow(def, now, CLIENT_DEFAULT_ID);
  await client.from("clients").upsert({
    id: CLIENT_DEFAULT_ID,
    name: "Cliente por defecto",
    slug: "default",
    created_at: now,
    updated_at: now,
  });
  const { error: insertError } = await client.from("flows").insert({
    ...row,
    created_at: now,
    updated_at: now,
  });
  if (insertError) throw new Error(insertError.message);
  setFlowClientId(def.id, CLIENT_DEFAULT_ID);
}

function filterFlowsInMemory(filter?: FlowListFilter, clientId?: string | null): MockFlowDefinition[] {
  let list = getMemoryState().flows.map((f) => ({ ...f }));
  if (clientId) {
    list = list.filter((f) => getFlowClientId(f.id) === clientId);
  }
  if (filter?.readyOnly) list = list.filter((f) => f.status === "listo");
  else if (filter?.status) list = list.filter((f) => f.status === filter.status);
  if (filter?.flowTypeId) {
    list = list.filter(
      (f) => f.flowTypeId === filter.flowTypeId || f.type === filter.flowTypeId,
    );
  }
  const q = filter?.q?.trim().toLocaleLowerCase("es");
  if (q) {
    list = list.filter((f) => {
      const blob = `${f.name} ${f.type} ${f.description ?? ""}`.toLocaleLowerCase("es");
      return q.split(/\s+/).every((t) => blob.includes(t));
    });
  }
  return list;
}

export async function listFlows(filter?: FlowListFilter): Promise<MockFlowDefinition[]> {
  const clientId = await resolveScopedClientId();
  if (!isSupabaseConfigured()) return filterFlowsInMemory(filter, clientId);

  const client = createSupabaseServerClient();
  if (!client) return filterFlowsInMemory(filter, clientId);

  await ensureSupabaseSeed(client);
  let query = client.from("flows").select("*");
  if (clientId) query = query.eq("client_id", clientId);
  if (filter?.readyOnly || filter?.status === "listo") query = query.eq("status", "listo");
  else if (filter?.status) query = query.eq("status", filter.status);
  if (filter?.flowTypeId) query = query.eq("flow_type_id", filter.flowTypeId);

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  let rows = ((data ?? []) as FlowRow[]).map(rowToFlowDefinition);
  if (filter?.q?.trim()) {
    const q = filter.q.trim().toLocaleLowerCase("es");
    rows = rows.filter((f) => {
      const blob = `${f.name} ${f.type} ${f.description ?? ""}`.toLocaleLowerCase("es");
      return q.split(/\s+/).every((t) => blob.includes(t));
    });
  }
  return rows;
}

export async function listReadyFlows(): Promise<FlowDefinition[]> {
  return listFlows({ readyOnly: true });
}

export async function getFlowById(flowId: string): Promise<FlowDefinition | null> {
  const clientId = await resolveScopedClientId();
  if (!isSupabaseConfigured()) return memoryGetFlowById(flowId, clientId ?? undefined);

  const client = createSupabaseServerClient();
  if (!client) return memoryGetFlowById(flowId, clientId ?? undefined);

  await ensureSupabaseSeed(client);
  let query = client.from("flows").select("*").eq("id", flowId);
  if (clientId) query = query.eq("client_id", clientId);
  const { data, error } = await query.maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  return rowToFlowDefinition(data as FlowRow);
}

export async function saveFlow(flow: MockFlowDefinition): Promise<MockFlowDefinition> {
  const sessionClientId = await resolveScopedClientId();
  const existingClientId = getFlowClientId(flow.id);
  const clientId = sessionClientId ?? existingClientId;
  if (!clientId) throw new Error("Missing client scope for flow save");
  const now = new Date().toISOString();
  const row = flowToRow(flow, now, clientId);

  if (!isSupabaseConfigured()) {
    const state = getMemoryState();
    const idx = state.flows.findIndex((f) => f.id === flow.id);
    if (idx >= 0) assertSameClient(getFlowClientId(flow.id), sessionClientId);
    if (idx >= 0) state.flows[idx] = flow;
    else state.flows.push(flow);
    setFlowClientId(flow.id, clientId);
    return flow;
  }

  const client = createSupabaseServerClient();
  if (!client) {
    getMemoryState().flows.push(flow);
    return flow;
  }

  const payload = { ...row, updated_at: now };
  const { data: existing } = await client
    .from("flows")
    .select("id, client_id")
    .eq("id", flow.id)
    .maybeSingle();
  if (existing) {
    assertSameClient((existing as { client_id?: string }).client_id, sessionClientId);
    let updateQuery = client.from("flows").update(payload).eq("id", flow.id);
    if (sessionClientId) updateQuery = updateQuery.eq("client_id", sessionClientId);
    const { error } = await updateQuery;
    if (error) throw new Error(error.message);
  } else {
    const { error } = await client.from("flows").insert({ ...payload, created_at: now });
    if (error) throw new Error(error.message);
  }

  const state = getMemoryState();
  const idx = state.flows.findIndex((f) => f.id === flow.id);
  if (idx >= 0) state.flows[idx] = flow;
  else state.flows.push(flow);
  setFlowClientId(flow.id, clientId);
  return flow;
}

export async function deleteFlow(flowId: string): Promise<void> {
  const clientId = await resolveScopedClientId();
  if (!isSupabaseConfigured()) {
    if (clientId && getFlowClientId(flowId) !== clientId) return;
    getMemoryState().flows = getMemoryState().flows.filter((f) => f.id !== flowId);
    delete getMemoryState().flowClientById[flowId];
    return;
  }
  const client = createSupabaseServerClient();
  if (!client) {
    if (clientId && getFlowClientId(flowId) !== clientId) return;
    getMemoryState().flows = getMemoryState().flows.filter((f) => f.id !== flowId);
    delete getMemoryState().flowClientById[flowId];
    return;
  }
  let query = client.from("flows").delete().eq("id", flowId);
  if (clientId) query = query.eq("client_id", clientId);
  const { error } = await query;
  if (error) throw new Error(error.message);
  getMemoryState().flows = getMemoryState().flows.filter((f) => f.id !== flowId);
  delete getMemoryState().flowClientById[flowId];
}

export async function activateFlow(flowId: string): Promise<{ ok: boolean; error?: string }> {
  const flows = await listFlows();
  const flow = flows.find((f) => f.id === flowId);
  if (!flow) return { ok: false, error: "Flujo no encontrado." };
  const validation = validateFlow(flow);
  if (!validation.isValid) {
    return { ok: false, error: validation.errors[0] ?? "Flujo inválido." };
  }
  const result = publishFlow(flows, flowId);
  if (!result.ok) return result;
  for (const f of flows) {
    if (f.lineageId === flow.lineageId || f.id === flow.id) await saveFlow(f);
  }
  return { ok: true };
}

export async function versionFlow(
  sourceFlowId: string,
): Promise<{ flow?: MockFlowDefinition; error?: string; existingDraftId?: string }> {
  const flows = await listFlows();
  const { flow, error, existingDraftId } = createVersionDraft(flows, sourceFlowId);
  if (error || !flow) return { error: error ?? "No se pudo versionar.", existingDraftId };
  await saveFlow(flow);
  return { flow };
}

async function isInstanceInClientScope(instance: FlowInstance, clientId: string | null): Promise<boolean> {
  if (!clientId) return true;
  // Prefer the tenant map (works even if the flow row is temporarily missing from the scoped list).
  const mapped = getFlowClientId(instance.flowId);
  if (mapped) return mapped === clientId;
  const flow = await getFlowById(instance.flowId);
  return flow !== null;
}

export async function getInstance(instanceId: string): Promise<FlowInstance | null> {
  const clientId = await resolveScopedClientId();
  if (!isSupabaseConfigured()) {
    const inst = memoryGetInstance(instanceId);
    if (!inst) return null;
    if (clientId && getFlowClientId(inst.flowId) !== clientId) return null;
    return inst;
  }

  const client = createSupabaseServerClient();
  if (!client) {
    const inst = memoryGetInstance(instanceId);
    if (!inst) return null;
    if (clientId && getFlowClientId(inst.flowId) !== clientId) return null;
    return inst;
  }

  const { data, error } = await client.from("instances").select("*").eq("id", instanceId).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const inst = rowToInstance(data as InstanceRow);
  if (!(await isInstanceInClientScope(inst, clientId))) return null;
  return inst;
}

export async function listInstances(status?: string): Promise<FlowInstance[]> {
  const clientId = await resolveScopedClientId();
  if (!isSupabaseConfigured()) {
    let list = memoryListInstances(status);
    if (clientId) list = list.filter((i) => getFlowClientId(i.flowId) === clientId);
    return list;
  }

  const client = createSupabaseServerClient();
  if (!client) {
    let list = memoryListInstances(status);
    if (clientId) list = list.filter((i) => getFlowClientId(i.flowId) === clientId);
    return list;
  }

  const { data: flowData, error: flowError } = clientId
    ? await client.from("flows").select("id").eq("client_id", clientId)
    : await client.from("flows").select("id");
  if (flowError) throw new Error(flowError.message);
  const flowIds = ((flowData ?? []) as { id: string }[]).map((r) => r.id);
  if (clientId && flowIds.length === 0) return [];

  let query = client.from("instances").select("*").order("started_at", { ascending: false });
  if (status) query = query.eq("status", status);
  if (clientId) query = query.in("flow_id", flowIds);

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return ((data ?? []) as InstanceRow[]).map(rowToInstance);
}

export async function saveInstance(instance: FlowInstance): Promise<FlowInstance> {
  const flow = await getFlowById(instance.flowId);
  if (!flow) throw new Error("Flujo no encontrado o sin permiso.");

  if (!isSupabaseConfigured()) {
    const sessionClientId = await resolveScopedClientId();
    const existing = memoryGetInstance(instance.id);
    if (existing) {
      assertSameClient(getFlowClientId(existing.flowId), sessionClientId);
    }
    return memorySaveInstance(instance);
  }

  const client = createSupabaseServerClient();
  if (!client) {
    const sessionClientId = await resolveScopedClientId();
    const existing = memoryGetInstance(instance.id);
    if (existing) assertSameClient(getFlowClientId(existing.flowId), sessionClientId);
    return memorySaveInstance(instance);
  }

  const row = instanceToRow(instance, instance.flowId);
  const now = new Date().toISOString();
  const payload = { ...row, updated_at: now };

  const sessionClientId = await resolveScopedClientId();
  const { data: existing } = await client
    .from("instances")
    .select("id, flow_id")
    .eq("id", instance.id)
    .maybeSingle();

  if (existing) {
    const { data: ownerFlow } = await client
      .from("flows")
      .select("client_id")
      .eq("id", (existing as { flow_id: string }).flow_id)
      .maybeSingle();
    assertSameClient((ownerFlow as { client_id?: string } | null)?.client_id, sessionClientId);
    const { error } = await client.from("instances").update(payload).eq("id", instance.id);
    if (error) throw new Error(error.message);
  } else {
    const { error } = await client.from("instances").insert({ ...payload, created_at: now });
    if (error) throw new Error(error.message);
  }

  memorySaveInstance(instance);
  return instance;
}

async function listGenericTable<T extends { client_id?: string }>(
  table: string,
  memoryPick: () => T[],
): Promise<T[]> {
  const clientId = await resolveScopedClientId();
  if (!isSupabaseConfigured()) {
    const rows = memoryPick();
    return clientId ? rows.filter((r) => r.client_id === clientId) : rows;
  }
  const client = createSupabaseServerClient();
  if (!client) {
    const rows = memoryPick();
    return clientId ? rows.filter((r) => r.client_id === clientId) : rows;
  }
  let query = client.from(table).select("*");
  if (clientId) query = query.eq("client_id", clientId);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []) as T[];
}

export async function listFlowTypes(): Promise<FlowTypeRow[]> {
  return listGenericTable("flow_types", () => getMemoryState().flowTypes);
}

async function saveClientScopedRow<T extends { id: string; client_id: string; created_at?: string }>(
  table: string,
  row: T,
  memoryRows: () => T[],
  label: string,
): Promise<T> {
  const sessionClientId = await resolveScopedClientId();
  const clientId = sessionClientId ?? row.client_id;
  if (!clientId) throw new Error(`Missing client scope for ${label} save`);
  const now = new Date().toISOString();
  const payload = { ...row, client_id: clientId, updated_at: now } as T & { updated_at: string };
  const rows = memoryRows();
  const idx = rows.findIndex((r) => r.id === row.id);
  if (idx >= 0) assertSameClient(rows[idx]?.client_id, sessionClientId);
  if (isSupabaseConfigured()) {
    const client = createSupabaseServerClient();
    if (client) {
      const { data: existing } = await client
        .from(table)
        .select("id, client_id")
        .eq("id", row.id)
        .maybeSingle();
      if (existing) {
        assertSameClient((existing as { client_id?: string }).client_id, sessionClientId);
      }
      const { error } = await client.from(table).upsert({ ...payload, created_at: row.created_at ?? now });
      if (error) throw new Error(error.message);
    }
  }
  if (idx >= 0) rows[idx] = { ...payload, created_at: row.created_at ?? now } as T;
  else rows.push({ ...payload, created_at: row.created_at ?? now } as T);
  return { ...payload, created_at: row.created_at ?? now } as T;
}

export async function saveFlowType(row: FlowTypeRow): Promise<FlowTypeRow> {
  return saveClientScopedRow("flow_types", row, () => getMemoryState().flowTypes, "flow type");
}

export async function deleteFlowType(id: string): Promise<void> {
  const clientId = await resolveScopedClientId();
  if (isSupabaseConfigured()) {
    const client = createSupabaseServerClient();
    if (client) {
      let query = client.from("flow_types").delete().eq("id", id);
      if (clientId) query = query.eq("client_id", clientId);
      const { error } = await query;
      if (error) throw new Error(error.message);
    }
  }
  getMemoryState().flowTypes = getMemoryState().flowTypes.filter((f) => {
    if (f.id !== id) return true;
    if (clientId && f.client_id !== clientId) return true;
    return false;
  });
}

export async function listEntities(): Promise<EntityRow[]> {
  return listGenericTable("entities", () => getMemoryState().entities);
}

export async function saveEntity(row: EntityRow): Promise<EntityRow> {
  return saveClientScopedRow("entities", row, () => getMemoryState().entities, "entity");
}

export async function deleteEntity(id: string): Promise<void> {
  const clientId = await resolveScopedClientId();
  if (isSupabaseConfigured()) {
    const client = createSupabaseServerClient();
    if (client) {
      let query = client.from("entities").delete().eq("id", id);
      if (clientId) query = query.eq("client_id", clientId);
      const { error } = await query;
      if (error) throw new Error(error.message);
    }
  }
  getMemoryState().entities = getMemoryState().entities.filter((e) => {
    if (e.id !== id) return true;
    if (clientId && e.client_id !== clientId) return true;
    return false;
  });
}

export async function listMasterDefinitions(): Promise<MasterDefinitionRow[]> {
  return listGenericTable("master_definitions", () => getMemoryState().masterDefinitions);
}

export async function saveMasterDefinition(row: MasterDefinitionRow): Promise<MasterDefinitionRow> {
  return saveClientScopedRow(
    "master_definitions",
    row,
    () => getMemoryState().masterDefinitions,
    "master definition",
  );
}

export async function deleteMasterDefinition(id: string): Promise<void> {
  const clientId = await resolveScopedClientId();
  if (isSupabaseConfigured()) {
    const client = createSupabaseServerClient();
    if (client) {
      let query = client.from("master_definitions").delete().eq("id", id);
      if (clientId) query = query.eq("client_id", clientId);
      const { error } = await query;
      if (error) throw new Error(error.message);
    }
  }
  getMemoryState().masterDefinitions = getMemoryState().masterDefinitions.filter((d) => {
    if (d.id !== id) return true;
    if (clientId && d.client_id !== clientId) return true;
    return false;
  });
}

export async function listMasterRecords(definitionId?: string): Promise<MasterRecordRow[]> {
  const all = await listGenericTable("master_records", () => getMemoryState().masterRecords);
  if (!definitionId) return all;
  return all.filter((r) => r.definition_id === definitionId);
}

export async function saveMasterRecord(row: MasterRecordRow): Promise<MasterRecordRow> {
  return saveClientScopedRow("master_records", row, () => getMemoryState().masterRecords, "master record");
}

export async function deleteMasterRecord(id: string): Promise<void> {
  const clientId = await resolveScopedClientId();
  if (isSupabaseConfigured()) {
    const client = createSupabaseServerClient();
    if (client) {
      let query = client.from("master_records").delete().eq("id", id);
      if (clientId) query = query.eq("client_id", clientId);
      const { error } = await query;
      if (error) throw new Error(error.message);
    }
  }
  getMemoryState().masterRecords = getMemoryState().masterRecords.filter((r) => {
    if (r.id !== id) return true;
    if (clientId && r.client_id !== clientId) return true;
    return false;
  });
}

export async function listMasterAudit(limit = 200): Promise<MasterAuditRow[]> {
  const clientId = await resolveScopedClientId();
  const sortByAtDesc = (rows: MasterAuditRow[]) =>
    [...rows].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());

  if (isSupabaseConfigured()) {
    const client = createSupabaseServerClient();
    if (client) {
      let query = client.from("master_audit").select("*").order("at", { ascending: false });
      if (clientId) query = query.eq("client_id", clientId);
      const { data, error } = await query.limit(limit);
      if (error) throw new Error(error.message);
      const rows = (data ?? []) as MasterAuditRow[];
      if (!clientId) return rows;
      // Re-filter legacy rows without client_id if the DB still has any.
      return (await filterMasterAuditByClient(rows, clientId)).slice(0, limit);
    }
  }

  const rows = sortByAtDesc(getMemoryState().masterAudit);
  if (!clientId) return rows.slice(0, limit);
  return (await filterMasterAuditByClient(rows, clientId)).slice(0, limit);
}

export async function appendMasterAudit(entry: MasterAuditRow): Promise<void> {
  const sessionClientId = await resolveScopedClientId();
  const payload: MasterAuditRow = {
    ...entry,
    client_id: entry.client_id || sessionClientId || CLIENT_DEFAULT_ID,
  };
  if (isSupabaseConfigured()) {
    const client = createSupabaseServerClient();
    if (client) {
      const { error } = await client.from("master_audit").insert(payload);
      if (error) throw new Error(error.message);
    }
  }
  getMemoryState().masterAudit.unshift(payload);
}

export async function listAppUsers(): Promise<AppUserRow[]> {
  if (!isSupabaseConfigured()) return getMemoryState().appUsers;
  const client = createSupabaseServerClient();
  if (!client) return getMemoryState().appUsers;
  const { data, error } = await client.from("app_users").select("*");
  if (error) throw new Error(error.message);
  return (data ?? []) as AppUserRow[];
}

export async function findAppUserById(id: string): Promise<AppUserRow | null> {
  const users = await listAppUsers();
  return users.find((u) => u.id === id) ?? null;
}

export async function findAppUserByUsername(username: string): Promise<AppUserRow | null> {
  const users = await listAppUsers();
  const key = username.trim().toLocaleLowerCase("es");
  return users.find((u) => u.username.toLocaleLowerCase("es") === key) ?? null;
}

export async function saveAppUser(row: AppUserRow): Promise<AppUserRow> {
  const now = new Date().toISOString();
  const { passwordForStorage } = await import("@/lib/auth/password");
  const password = row.password ? await passwordForStorage(row.password) : row.password;
  const payload = {
    ...row,
    password,
    client_id: row.client_id ?? CLIENT_DEFAULT_ID,
    updated_at: now,
  };
  if (isSupabaseConfigured()) {
    const client = createSupabaseServerClient();
    if (client) {
      const { error } = await client.from("app_users").upsert({ ...payload, created_at: row.created_at ?? now });
      if (error) throw new Error(error.message);
    }
  }
  const state = getMemoryState();
  const idx = state.appUsers.findIndex((u) => u.id === row.id);
  if (idx >= 0) state.appUsers[idx] = payload;
  else state.appUsers.push({ ...payload, created_at: row.created_at ?? now });
  return payload;
}

export function getAppStateSnapshot() {
  return getMemoryState();
}

/** Memory-only slice; prefer {@link loadClientAppStateSnapshot} for backups when Supabase is configured. */
export function getClientAppStateSnapshot(clientId: string): MockAppState {
  return sliceAppStateForClient(getMemoryState(), clientId);
}
