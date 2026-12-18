import type { FlowDefinition, FlowInstance } from "@/lib/engine/flow-types";
import { createSampleFlowDefinition } from "@/lib/engine/sample-flow";
import { createVersionDraft, publishFlow } from "@/lib/flow-lifecycle";
import { validateFlow } from "@/lib/flow-validation";
import { createSupabaseServerClient, isSupabaseConfigured } from "@/lib/supabase/server";
import type {
  AppUserRow,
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
  getFlowClientId,
  getMemoryState,
  setFlowClientId,
} from "./memory-full-state";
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
  const { getSessionAppUser } = await import("@/lib/auth/session");
  const user = await getSessionAppUser();
  return user?.client_id ?? null;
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
  const { data: existing } = await client.from("flows").select("id").eq("id", flow.id).maybeSingle();
  if (existing) {
    const { error } = await client.from("flows").update(payload).eq("id", flow.id);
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

export async function versionFlow(sourceFlowId: string): Promise<{ flow?: MockFlowDefinition; error?: string }> {
  const flows = await listFlows();
  const { flow, error } = createVersionDraft(flows, sourceFlowId);
  if (error || !flow) return { error: error ?? "No se pudo versionar." };
  await saveFlow(flow);
  return { flow };
}

async function isInstanceInClientScope(instance: FlowInstance, clientId: string | null): Promise<boolean> {
  if (!clientId) return true;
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

  if (!isSupabaseConfigured()) return memorySaveInstance(instance);

  const client = createSupabaseServerClient();
  if (!client) return memorySaveInstance(instance);

  const row = instanceToRow(instance, instance.flowId);
  const now = new Date().toISOString();
  const payload = { ...row, updated_at: now };

  const { data: existing } = await client.from("instances").select("id").eq("id", instance.id).maybeSingle();

  if (existing) {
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

export async function saveFlowType(row: FlowTypeRow): Promise<FlowTypeRow> {
  const clientId = (await resolveScopedClientId()) ?? row.client_id;
  if (!clientId) throw new Error("Missing client scope for flow type save");
  const now = new Date().toISOString();
  const payload = { ...row, client_id: clientId, updated_at: now };
  if (isSupabaseConfigured()) {
    const client = createSupabaseServerClient();
    if (client) {
      const { error } = await client.from("flow_types").upsert({ ...payload, created_at: row.created_at ?? now });
      if (error) throw new Error(error.message);
    }
  }
  const state = getMemoryState();
  const idx = state.flowTypes.findIndex((f) => f.id === row.id);
  if (idx >= 0) state.flowTypes[idx] = payload;
  else state.flowTypes.push({ ...payload, created_at: row.created_at ?? now });
  return payload as FlowTypeRow;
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
  const clientId = (await resolveScopedClientId()) ?? row.client_id;
  if (!clientId) throw new Error("Missing client scope for entity save");
  const now = new Date().toISOString();
  const payload = { ...row, client_id: clientId, updated_at: now };
  if (isSupabaseConfigured()) {
    const client = createSupabaseServerClient();
    if (client) {
      const { error } = await client.from("entities").upsert({ ...payload, created_at: row.created_at ?? now });
      if (error) throw new Error(error.message);
    }
  }
  const state = getMemoryState();
  const idx = state.entities.findIndex((e) => e.id === row.id);
  if (idx >= 0) state.entities[idx] = payload;
  else state.entities.push({ ...payload, created_at: row.created_at ?? now });
  return payload;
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
  const clientId = (await resolveScopedClientId()) ?? row.client_id;
  if (!clientId) throw new Error("Missing client scope for master definition save");
  const now = new Date().toISOString();
  const payload = { ...row, client_id: clientId, updated_at: now };
  if (isSupabaseConfigured()) {
    const client = createSupabaseServerClient();
    if (client) {
      const { error } = await client
        .from("master_definitions")
        .upsert({ ...payload, created_at: row.created_at ?? now });
      if (error) throw new Error(error.message);
    }
  }
  const state = getMemoryState();
  const idx = state.masterDefinitions.findIndex((d) => d.id === row.id);
  if (idx >= 0) state.masterDefinitions[idx] = payload;
  else state.masterDefinitions.push({ ...payload, created_at: row.created_at ?? now });
  return payload;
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
  const clientId = (await resolveScopedClientId()) ?? row.client_id;
  if (!clientId) throw new Error("Missing client scope for master record save");
  const now = new Date().toISOString();
  const payload = { ...row, client_id: clientId, updated_at: now };
  if (isSupabaseConfigured()) {
    const client = createSupabaseServerClient();
    if (client) {
      const { error } = await client
        .from("master_records")
        .upsert({ ...payload, created_at: row.created_at ?? now });
      if (error) throw new Error(error.message);
    }
  }
  const state = getMemoryState();
  const idx = state.masterRecords.findIndex((r) => r.id === row.id);
  if (idx >= 0) state.masterRecords[idx] = payload;
  else state.masterRecords.push({ ...payload, created_at: row.created_at ?? now });
  return payload;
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
  if (!isSupabaseConfigured()) {
    return getMemoryState().masterAudit.slice(0, limit);
  }
  const client = createSupabaseServerClient();
  if (!client) return getMemoryState().masterAudit.slice(0, limit);
  const { data, error } = await client
    .from("master_audit")
    .select("*")
    .order("at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return (data ?? []) as MasterAuditRow[];
}

export async function appendMasterAudit(entry: MasterAuditRow): Promise<void> {
  if (isSupabaseConfigured()) {
    const client = createSupabaseServerClient();
    if (client) {
      const { error } = await client.from("master_audit").insert(entry);
      if (error) throw new Error(error.message);
    }
  }
  getMemoryState().masterAudit.unshift(entry);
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
  const payload = {
    ...row,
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
