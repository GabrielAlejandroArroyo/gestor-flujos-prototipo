import type { MockAppState } from "./memory-full-state";
import { getMemoryState } from "./memory-full-state";
import { sliceAppStateForClient } from "./client-state";
import { rowToFlowDefinition } from "./flow-mapper";
import { rowToInstance } from "./instance-mapper";
import { createSupabaseServerClient, isSupabaseConfigured } from "@/lib/supabase/server";
import type {
  AppUserRow,
  ClientApiKeyRow,
  ClientRow,
  EntityRow,
  FlowRow,
  FlowTypeRow,
  InstanceRow,
  MasterAuditRow,
  MasterDefinitionRow,
  MasterRecordRow,
} from "@/lib/supabase/types";
import type { DbClient } from "./import-state";
import { selectInBatches } from "./import-state";

function resolveDbClient(dbOverride: DbClient | null | undefined): DbClient | null {
  if (dbOverride !== undefined) return dbOverride;
  return isSupabaseConfigured() ? createSupabaseServerClient() : null;
}

async function loadInstancesForFlows(client: DbClient, flowIds: string[]): Promise<InstanceRow[]> {
  if (flowIds.length === 0) return [];
  return selectInBatches<InstanceRow>("instances", flowIds, (batch) =>
    client.from("instances").select("*").in("flow_id", batch),
  );
}

async function loadFromSupabase(client: DbClient, clientId: string): Promise<MockAppState> {
  const [
    clientRes,
    flowsRes,
    flowTypesRes,
    entitiesRes,
    defsRes,
    recsRes,
    usersRes,
    keysRes,
    auditRes,
  ] = await Promise.all([
    client.from("clients").select("*").eq("id", clientId).maybeSingle(),
    client.from("flows").select("*").eq("client_id", clientId),
    client.from("flow_types").select("*").eq("client_id", clientId),
    client.from("entities").select("*").eq("client_id", clientId),
    client.from("master_definitions").select("*").eq("client_id", clientId),
    client.from("master_records").select("*").eq("client_id", clientId),
    client.from("app_users").select("*").eq("client_id", clientId),
    client.from("client_api_keys").select("*").eq("client_id", clientId),
    client.from("master_audit").select("*").eq("client_id", clientId),
  ]);

  const err =
    clientRes.error ??
    flowsRes.error ??
    flowTypesRes.error ??
    entitiesRes.error ??
    defsRes.error ??
    recsRes.error ??
    usersRes.error ??
    keysRes.error ??
    auditRes.error;
  if (err) throw new Error(err.message);

  const flowRows = (flowsRes.data ?? []) as FlowRow[];
  const flows = flowRows.map(rowToFlowDefinition);
  const flowIds = flows.map((f) => f.id);
  const instanceRows = await loadInstancesForFlows(client, flowIds);

  const flowClientById: Record<string, string> = {};
  for (const id of flowIds) flowClientById[id] = clientId;

  const clients: ClientRow[] = clientRes.data ? [clientRes.data as ClientRow] : [];

  return {
    clients,
    flows,
    flowClientById,
    instances: instanceRows.map(rowToInstance),
    flowTypes: (flowTypesRes.data ?? []) as FlowTypeRow[],
    entities: (entitiesRes.data ?? []) as EntityRow[],
    masterDefinitions: (defsRes.data ?? []) as MasterDefinitionRow[],
    masterRecords: (recsRes.data ?? []) as MasterRecordRow[],
    masterAudit: (auditRes.data ?? []) as MasterAuditRow[],
    appUsers: (usersRes.data ?? []) as AppUserRow[],
    apiKeys: (keysRes.data ?? []) as ClientApiKeyRow[],
  };
}

/**
 * Client slice for backup export. Reads Supabase when configured (fresh server has empty memory).
 */
export async function loadClientAppStateSnapshot(
  clientId: string,
  dbOverride?: DbClient | null,
): Promise<MockAppState> {
  const client = resolveDbClient(dbOverride);
  if (!client) {
    return sliceAppStateForClient(getMemoryState(), clientId);
  }
  return loadFromSupabase(client, clientId);
}