import type { MockAppState } from "./memory-full-state";
import { getMemoryState, replaceMemoryState } from "./memory-full-state";
import { createSupabaseServerClient, isSupabaseConfigured } from "@/lib/supabase/server";
import type { MockFlowDefinition } from "./flow-mapper";
import { flowToRow } from "./flow-mapper";
import { instanceToRow } from "./instance-mapper";
import { upsertClientAppState } from "./client-state";
import { withoutDisabledDemoKeys } from "@/lib/auth/demo-api-keys";
import { passwordForStorage } from "@/lib/auth/password";
import { MASKED_TOKEN } from "@/lib/mock/bootstrap";
import type { AppUserRow } from "@/lib/supabase/types";

export type DbClient = NonNullable<ReturnType<typeof createSupabaseServerClient>>;

/** Keeps PostgREST `.in(...)` URLs well under the length limit (414) on large backups. */
const IN_BATCH_SIZE = 100;

type QueryResult = { data: unknown; error: { message: string } | null };

export async function selectInBatches<T>(
  table: string,
  values: string[],
  query: (batch: string[]) => PromiseLike<QueryResult>,
): Promise<T[]> {
  const rows: T[] = [];
  for (let i = 0; i < values.length; i += IN_BATCH_SIZE) {
    const { data, error } = await query(values.slice(i, i + IN_BATCH_SIZE));
    if (error) throw new Error(`${table}: ${error.message}`);
    rows.push(...((data ?? []) as T[]));
  }
  return rows;
}

async function upsertTable(
  client: DbClient,
  table: string,
  rows: Record<string, unknown>[],
): Promise<void> {
  if (rows.length === 0) return;
  const { error } = await client.from(table).upsert(rows, { onConflict: "id" });
  if (error) throw new Error(`${table}: ${error.message}`);
}

async function mapAppUsersForStorage(users: AppUserRow[], updatedAt: string): Promise<AppUserRow[]> {
  return Promise.all(
    users.map(async (r) => ({
      ...r,
      password: r.password ? await passwordForStorage(r.password) : r.password,
      updated_at: updatedAt,
    })),
  );
}

function getDbClient(): DbClient | null {
  return isSupabaseConfigured() ? createSupabaseServerClient() : null;
}

function resolveDbClient(dbOverride: DbClient | null | undefined): DbClient | null {
  return dbOverride === undefined ? getDbClient() : dbOverride;
}

/** Upserts every table except `clients`. */
async function upsertStateRows(client: DbClient, state: MockAppState, now: string): Promise<void> {
  await upsertTable(
    client,
    "flow_types",
    state.flowTypes.map((r) => ({ ...r, updated_at: now })),
  );
  await upsertTable(
    client,
    "entities",
    state.entities.map((r) => ({ ...r, updated_at: now })),
  );
  await upsertTable(
    client,
    "master_definitions",
    state.masterDefinitions.map((r) => ({ ...r, updated_at: now })),
  );
  await upsertTable(
    client,
    "master_records",
    state.masterRecords.map((r) => ({ ...r, updated_at: now })),
  );
  await upsertTable(
    client,
    "master_audit",
    state.masterAudit.map((r) => ({ ...r, created_at: r.created_at ?? now })),
  );
  const appUserRows = await mapAppUsersForStorage(state.appUsers, now);
  await upsertTable(client, "app_users", appUserRows as unknown as Record<string, unknown>[]);
  await upsertTable(
    client,
    "client_api_keys",
    withoutDisabledDemoKeys(state.apiKeys ?? []).map((r) => ({ ...r, updated_at: now })),
  );

  const flowRows = state.flows.map((f) => {
    const clientId = state.flowClientById[f.id];
    if (!clientId) throw new Error(`Missing client_id for flow ${f.id}`);
    const row = flowToRow(f as MockFlowDefinition, now, clientId);
    return { ...row, created_at: row.created_at ?? now, updated_at: now };
  });
  await upsertTable(client, "flows", flowRows);

  const instanceRows = state.instances.map((inst) => {
    const row = instanceToRow(inst, inst.flowId);
    return { ...row, created_at: now, updated_at: now };
  });
  await upsertTable(client, "instances", instanceRows);
}

/**
 * Importa el estado completo del mock a memoria o Supabase.
 */
export async function importAppState(state: MockAppState): Promise<void> {
  const client = getDbClient();
  if (!client) {
    replaceMemoryState(state);
    return;
  }

  const now = new Date().toISOString();
  await upsertTable(
    client,
    "clients",
    state.clients.map((r) => ({ ...r, updated_at: now })),
  );
  await upsertStateRows(client, state, now);
  replaceMemoryState(state);
}

type OwnedTable =
  | "flows"
  | "flow_types"
  | "entities"
  | "master_definitions"
  | "master_records"
  | "master_audit"
  | "app_users"
  | "client_api_keys";

export type OwnershipConflict = { table: string; id: string };

/** Owner per existing id: `null` when the row exists without an owner; missing ids are absent. */
type Owners = Map<string, string | null>;
type KeyedOwner = { id: string; client_id: string | null; key: string };

function unique(values: string[]): string[] {
  return [...new Set(values)];
}

function memoryRows(table: OwnedTable): Array<{ id: string; client_id: string | null }> {
  const state = getMemoryState();
  if (table === "flows") {
    return state.flows.map((f) => ({ id: f.id, client_id: state.flowClientById[f.id] ?? null }));
  }
  const byTable = {
    flow_types: state.flowTypes,
    entities: state.entities,
    master_definitions: state.masterDefinitions,
    master_records: state.masterRecords,
    master_audit: state.masterAudit,
    app_users: state.appUsers,
    client_api_keys: state.apiKeys ?? [],
  } satisfies Record<Exclude<OwnedTable, "flows">, Array<{ id: string; client_id: string }>>;
  return byTable[table].map((r) => ({ id: r.id, client_id: r.client_id ?? null }));
}

async function ownersById(client: DbClient | null, table: OwnedTable, ids: string[]): Promise<Owners> {
  const wanted = unique(ids);
  if (wanted.length === 0) return new Map();
  if (!client) {
    const set = new Set(wanted);
    return new Map(memoryRows(table).filter((r) => set.has(r.id)).map((r) => [r.id, r.client_id]));
  }
  const rows = await selectInBatches<{ id: string; client_id: string | null }>(table, wanted, (batch) =>
    client.from(table).select("id, client_id").in("id", batch),
  );
  return new Map(rows.map((r) => [r.id, r.client_id ?? null]));
}

async function instanceOwners(client: DbClient | null, ids: string[]): Promise<Owners> {
  const wanted = unique(ids);
  if (wanted.length === 0) return new Map();
  let links: Array<{ id: string; flow_id: string }>;
  if (!client) {
    const set = new Set(wanted);
    links = getMemoryState()
      .instances.filter((i) => set.has(i.id))
      .map((i) => ({ id: i.id, flow_id: i.flowId }));
  } else {
    links = await selectInBatches<{ id: string; flow_id: string }>("instances", wanted, (batch) =>
      client.from("instances").select("id, flow_id").in("id", batch),
    );
  }
  const flowOwners = await ownersById(client, "flows", links.map((l) => l.flow_id));
  return new Map(links.map((l) => [l.id, flowOwners.get(l.flow_id) ?? null]));
}

async function ownersByUniqueKey(
  client: DbClient | null,
  table: "app_users" | "client_api_keys",
  column: "username" | "token",
  keys: string[],
): Promise<KeyedOwner[]> {
  const wanted = unique(keys);
  if (wanted.length === 0) return [];
  if (!client) {
    const set = new Set(wanted);
    const rows: Array<{ id: string; client_id: string; username?: string; token?: string }> =
      table === "app_users" ? getMemoryState().appUsers : (getMemoryState().apiKeys ?? []);
    return rows
      .filter((r) => set.has(String(r[column])))
      .map((r) => ({ id: r.id, client_id: r.client_id ?? null, key: String(r[column]) }));
  }
  const rows = await selectInBatches<Record<string, string | null>>(table, wanted, (batch) =>
    client.from(table).select(`id, client_id, ${column}`).in(column, batch),
  );
  return rows.map((r) => ({
    id: String(r.id),
    client_id: r.client_id ?? null,
    key: String(r[column]),
  }));
}

/**
 * Finds incoming rows that would modify, re-own or attach to data the client does not own.
 * Rows without an owner (legacy/global) count as foreign. `state` must be stamped first.
 */
export async function findForeignOwnership(
  state: MockAppState,
  clientId: string,
  dbOverride?: DbClient | null,
): Promise<OwnershipConflict[]> {
  const client = resolveDbClient(dbOverride);
  const conflicts: OwnershipConflict[] = [];
  const isForeign = (owners: Owners, id: string) => owners.has(id) && owners.get(id) !== clientId;

  const idsByTable: Array<[OwnedTable, string[]]> = [
    ["flows", state.flows.map((f) => f.id)],
    ["flow_types", state.flowTypes.map((r) => r.id)],
    ["entities", state.entities.map((r) => r.id)],
    ["master_definitions", state.masterDefinitions.map((r) => r.id)],
    ["master_records", state.masterRecords.map((r) => r.id)],
    ["master_audit", state.masterAudit.map((r) => r.id)],
    ["app_users", state.appUsers.map((r) => r.id)],
    ["client_api_keys", (state.apiKeys ?? []).map((r) => r.id)],
  ];
  for (const [table, ids] of idsByTable) {
    const owners = await ownersById(client, table, ids);
    for (const id of unique(ids)) if (isForeign(owners, id)) conflicts.push({ table, id });
  }

  const instOwners = await instanceOwners(client, state.instances.map((i) => i.id));
  for (const id of unique(state.instances.map((i) => i.id))) {
    if (isForeign(instOwners, id)) conflicts.push({ table: "instances", id });
  }

  const incomingFlowIds = new Set(state.flows.map((f) => f.id));
  const outsideInstances = state.instances.filter((i) => !incomingFlowIds.has(i.flowId));
  const parentFlowOwners = await ownersById(client, "flows", outsideInstances.map((i) => i.flowId));
  for (const inst of outsideInstances) {
    if (parentFlowOwners.get(inst.flowId) !== clientId) conflicts.push({ table: "instances", id: inst.id });
  }

  const incomingTypeIds = new Set(state.flowTypes.map((r) => r.id));
  const outsideFlows = state.flows.filter((f) => f.flowTypeId && !incomingTypeIds.has(f.flowTypeId));
  const typeOwners = await ownersById(client, "flow_types", outsideFlows.map((f) => f.flowTypeId as string));
  for (const flow of outsideFlows) {
    if (isForeign(typeOwners, flow.flowTypeId as string)) conflicts.push({ table: "flows", id: flow.id });
  }

  const incomingDefIds = new Set(state.masterDefinitions.map((r) => r.id));
  const outsideRecords = state.masterRecords.filter((r) => !incomingDefIds.has(r.definition_id));
  const defOwners = await ownersById(client, "master_definitions", outsideRecords.map((r) => r.definition_id));
  for (const rec of outsideRecords) {
    if (isForeign(defOwners, rec.definition_id)) conflicts.push({ table: "master_records", id: rec.id });
  }

  const incomingEntityIds = new Set(state.entities.map((r) => r.id));
  const entityRefs = state.masterDefinitions.map((d) => ({
    id: d.id,
    refs: ((d.entity_ids as string[] | null) ?? []).filter((e) => !incomingEntityIds.has(e)),
  }));
  const entityOwners = await ownersById(client, "entities", entityRefs.flatMap((d) => d.refs));
  for (const def of entityRefs) {
    if (def.refs.some((e) => isForeign(entityOwners, e))) {
      conflicts.push({ table: "master_definitions", id: def.id });
    }
  }

  const collides = (existing: KeyedOwner[], key: string, id: string) =>
    existing.some((e) => e.key === key && (e.id !== id || e.client_id !== clientId));

  const usernames = await ownersByUniqueKey(client, "app_users", "username", state.appUsers.map((u) => u.username));
  const repeatedUsernames = repeatedKeys(state.appUsers.map((u) => u.username));
  for (const user of state.appUsers) {
    if (collides(usernames, user.username, user.id) || repeatedUsernames.has(user.username)) {
      conflicts.push({ table: "app_users", id: user.id });
    }
  }

  const realKeys = (state.apiKeys ?? []).filter((k) => k.token !== MASKED_TOKEN);
  const tokens = await ownersByUniqueKey(client, "client_api_keys", "token", realKeys.map((k) => k.token));
  const repeatedTokens = repeatedKeys(realKeys.map((k) => k.token));
  for (const key of realKeys) {
    if (collides(tokens, key.token, key.id) || repeatedTokens.has(key.token)) {
      conflicts.push({ table: "client_api_keys", id: key.id });
    }
  }

  return conflicts;
}

/** Unique-key values used by more than one incoming row; upserting them would fail mid-write. */
function repeatedKeys(keys: string[]): Set<string> {
  const seen = new Set<string>();
  const repeated = new Set<string>();
  for (const key of keys) (seen.has(key) ? repeated : seen).add(key);
  return repeated;
}

/** Own secrets by id, so masked tokens and omitted passwords keep their real values. */
async function loadOwnSecrets(
  client: DbClient | null,
  clientId: string,
  keyIds: string[],
  userIds: string[],
): Promise<{ tokens: Map<string, string>; passwords: Map<string, string> }> {
  if (!client) {
    const state = getMemoryState();
    const keySet = new Set(keyIds);
    const userSet = new Set(userIds);
    return {
      tokens: new Map(
        (state.apiKeys ?? [])
          .filter((k) => k.client_id === clientId && keySet.has(k.id))
          .map((k) => [k.id, k.token]),
      ),
      passwords: new Map(
        state.appUsers
          .filter((u) => u.client_id === clientId && userSet.has(u.id))
          .map((u) => [u.id, u.password]),
      ),
    };
  }
  const keyRows = await selectInBatches<{ id: string; token: string }>(
    "client_api_keys",
    unique(keyIds),
    (batch) => client.from("client_api_keys").select("id, token").eq("client_id", clientId).in("id", batch),
  );
  const userRows = await selectInBatches<{ id: string; password: string }>(
    "app_users",
    unique(userIds),
    (batch) => client.from("app_users").select("id, password").eq("client_id", clientId).in("id", batch),
  );
  return {
    tokens: new Map(keyRows.map((r) => [r.id, r.token])),
    passwords: new Map(userRows.map((r) => [r.id, r.password])),
  };
}

export type ClientImportResult = {
  /** Rows actually persisted (after secret restoration and drops). */
  imported: MockAppState;
  dropped: { apiKeys: number; appUsers: number };
};

/**
 * Imports one client's slice: never touches `clients` or other clients' rows.
 * `state` must be stamped and pass {@link findForeignOwnership} first.
 * Masked tokens / omitted passwords keep the stored value; rows with no stored value are dropped.
 */
export async function importClientAppState(
  state: MockAppState,
  clientId: string,
  dbOverride?: DbClient | null,
): Promise<ClientImportResult> {
  const client = resolveDbClient(dbOverride);
  const apiKeys = state.apiKeys ?? [];
  const maskedKeyIds = apiKeys.filter((k) => k.token === MASKED_TOKEN).map((k) => k.id);
  const passwordlessIds = state.appUsers.filter((u) => !u.password).map((u) => u.id);
  const secrets = await loadOwnSecrets(client, clientId, maskedKeyIds, passwordlessIds);

  const slice: MockAppState = {
    ...state,
    clients: [],
    apiKeys: withoutDisabledDemoKeys(
      apiKeys.flatMap((k) => {
        if (k.token !== MASKED_TOKEN) return [k];
        const token = secrets.tokens.get(k.id);
        return token ? [{ ...k, token }] : [];
      }),
    ),
    appUsers: state.appUsers.flatMap((u) => {
      if (u.password) return [u];
      const password = secrets.passwords.get(u.id);
      return password ? [{ ...u, password }] : [];
    }),
  };

  if (client) await upsertStateRows(client, slice, new Date().toISOString());

  replaceMemoryState(upsertClientAppState(getMemoryState(), slice, clientId));
  return {
    imported: slice,
    dropped: {
      apiKeys: apiKeys.length - (slice.apiKeys ?? []).length,
      appUsers: state.appUsers.length - slice.appUsers.length,
    },
  };
}
