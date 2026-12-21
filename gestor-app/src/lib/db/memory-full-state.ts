/**
 * Estado en memoria del mock completo (fallback sin Supabase).
 */
import type { FlowDefinition, FlowInstance } from "@/lib/engine/flow-types";
import { CLIENT_DEMO_A_ID, CLIENT_DEMO_B_ID, CLIENT_DEFAULT_ID } from "@/lib/auth/client-ids";
import type {
  AppUserRow,
  ClientApiKeyRow,
  ClientRow,
  EntityRow,
  FlowTypeRow,
  MasterAuditRow,
  MasterDefinitionRow,
  MasterRecordRow,
} from "@/lib/supabase/types";
import type { MockFlowDefinition } from "./flow-mapper";
import { flowToRow, rowToFlowDefinition } from "./flow-mapper";
import type { FlowRow } from "@/lib/supabase/types";
import { createSampleFlowDefinition } from "@/lib/engine/sample-flow";
import { createId } from "@/lib/ids";
import { areDemoApiKeysEnabled, DEMO_API_KEY_ROWS } from "@/lib/auth/demo-api-keys";

export interface MockAppState {
  clients: ClientRow[];
  flows: MockFlowDefinition[];
  /** Tenant key per flow id (flows in mock JSON omit client_id). */
  flowClientById: Record<string, string>;
  instances: FlowInstance[];
  flowTypes: FlowTypeRow[];
  entities: EntityRow[];
  masterDefinitions: MasterDefinitionRow[];
  masterRecords: MasterRecordRow[];
  masterAudit: MasterAuditRow[];
  appUsers: AppUserRow[];
  apiKeys: ClientApiKeyRow[];
}

const g = globalThis as typeof globalThis & { __gestorMockState?: MockAppState };

function now(): string {
  return new Date().toISOString();
}

function defaultClients(ts: string): ClientRow[] {
  return [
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
}

function seed(): MockAppState {
  const defA = createSampleFlowDefinition() as MockFlowDefinition;
  defA.id = createId("flow");
  defA.name = "Flujo demo cliente A";
  const defB = createSampleFlowDefinition() as MockFlowDefinition;
  defB.id = createId("flow");
  defB.name = "Flujo demo cliente B";
  const ts = now();
  return {
    clients: defaultClients(ts),
    flows: [defA, defB],
    flowClientById: {
      [defA.id]: CLIENT_DEMO_A_ID,
      [defB.id]: CLIENT_DEMO_B_ID,
    },
    instances: [],
    flowTypes: [],
    entities: [],
    masterDefinitions: [],
    masterRecords: [],
    masterAudit: [],
    appUsers: [
      {
        id: "user_demo_a",
        username: "luna",
        display_name: "Luna Rivera",
        password: "1234",
        active: true,
        avatar_seed: "luna",
        is_system: false,
        login_allowed: true,
        client_id: CLIENT_DEMO_A_ID,
        created_at: ts,
        updated_at: ts,
      },
      {
        id: "user_demo_b",
        username: "mateo",
        display_name: "Mateo Díaz",
        password: "1234",
        active: true,
        avatar_seed: "mateo",
        is_system: false,
        login_allowed: true,
        client_id: CLIENT_DEMO_B_ID,
        created_at: ts,
        updated_at: ts,
      },
    ],
    apiKeys: DEMO_API_KEY_ROWS.filter(() => areDemoApiKeysEnabled()).map((k) => ({
      id: k.id,
      client_id: k.client_id,
      name: k.name,
      token: k.token,
      active: k.active,
      created_at: ts,
      updated_at: ts,
    })),
  };
}

export function getMemoryState(): MockAppState {
  if (!g.__gestorMockState) g.__gestorMockState = seed();
  return g.__gestorMockState;
}

export function replaceMemoryState(state: MockAppState): void {
  g.__gestorMockState = {
    ...state,
    apiKeys: state.apiKeys ?? [],
  };
}

export function getFlowClientId(flowId: string): string | undefined {
  return getMemoryState().flowClientById[flowId];
}

export function setFlowClientId(flowId: string, clientId: string): void {
  getMemoryState().flowClientById[flowId] = clientId;
}

export function memoryFlowRows(): FlowRow[] {
  const ts = now();
  const state = getMemoryState();
  return state.flows.map((f) => {
    const clientId = state.flowClientById[f.id] ?? CLIENT_DEFAULT_ID;
    const row = flowToRow(f, ts, clientId);
    return { ...row, created_at: row.created_at ?? ts, updated_at: row.updated_at ?? ts };
  });
}

export function memoryUpsertFlow(flow: MockFlowDefinition): MockFlowDefinition {
  const state = getMemoryState();
  const idx = state.flows.findIndex((f) => f.id === flow.id);
  if (idx >= 0) state.flows[idx] = flow;
  else state.flows.push(flow);
  return flow;
}

export function memoryDeleteFlow(flowId: string): void {
  const state = getMemoryState();
  state.flows = state.flows.filter((f) => f.id !== flowId);
  delete state.flowClientById[flowId];
}

export function memoryListFlowDefinitions(filter?: {
  status?: string;
  q?: string;
  flowTypeId?: string;
  clientId?: string;
}): MockFlowDefinition[] {
  let list = getMemoryState().flows;
  if (filter?.clientId) {
    list = list.filter((f) => getMemoryState().flowClientById[f.id] === filter.clientId);
  }
  if (filter?.status) list = list.filter((f) => f.status === filter.status);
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
  return list.map((f) => ({ ...f }));
}

export function memoryGetFlowDefinition(flowId: string, clientId?: string): MockFlowDefinition | null {
  const flow = getMemoryState().flows.find((f) => f.id === flowId);
  if (!flow) return null;
  if (clientId && getMemoryState().flowClientById[flowId] !== clientId) return null;
  return { ...flow };
}

export function memoryFlowRowToDefinition(row: FlowRow): MockFlowDefinition {
  return rowToFlowDefinition(row);
}