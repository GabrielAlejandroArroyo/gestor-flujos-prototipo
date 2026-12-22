import { expect, test } from "@playwright/test";
import { loadClientAppStateSnapshot } from "../src/lib/db/client-snapshot";
import type { DbClient } from "../src/lib/db/import-state";
import { getMemoryState, replaceMemoryState } from "../src/lib/db/memory-full-state";
import { withEnv } from "./with-env";

const CLIENT_A = "client_demo_a";
const CLIENT_B = "client_demo_b";

type Row = Record<string, unknown>;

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

function flowRow(id: string, name: string, clientId: string): Row {
  const def = flowJson(id, name, clientId);
  const ts = "2025-01-01T00:00:00.000Z";
  return {
    id,
    client_id: clientId,
    name,
    type: String(def.type),
    description: null,
    status: def.status,
    definition: def,
    lineage_id: id,
    version: null,
    supersedes_flow_id: null,
    flow_type_id: null,
    created_at: ts,
    updated_at: ts,
  };
}

/** Stand-in for Supabase reads used by {@link loadClientAppStateSnapshot}. */
function fakeDb(tables: Record<string, Row[]>): DbClient {
  const select = (table: string) => {
    const filters: Array<(r: Row) => boolean> = [];
    const builder = {
      eq(column: string, value: unknown) {
        filters.push((r) => r[column] === value);
        return builder;
      },
      in(column: string, values: unknown[]) {
        filters.push((r) => values.includes(r[column]));
        return builder;
      },
      maybeSingle() {
        return Promise.resolve({
          data: (tables[table] ?? []).filter((r) => filters.every((f) => f(r)))[0] ?? null,
          error: null,
        });
      },
      then<R>(onOk: (v: { data: Row[]; error: null }) => R) {
        const data = (tables[table] ?? []).filter((r) => filters.every((f) => f(r)));
        return Promise.resolve({ data, error: null }).then(onOk);
      },
    };
    return builder;
  };
  return {
    from: (table: string) => ({
      select: () => select(table),
    }),
  } as unknown as DbClient;
}

test.describe("Client backup from Supabase (#33)", () => {
  test("UC-EXPORT-SUPABASE-COLD — export reads DB when memory is empty", async () => {
    await withEnv({ GESTOR_FORCE_MEMORY_DB: undefined }, async () => {
      const saved = structuredClone(getMemoryState());
      try {
        replaceMemoryState({
          ...saved,
          flows: [],
          flowClientById: {},
          instances: [],
          flowTypes: [],
          entities: [],
          masterDefinitions: [],
          masterRecords: [],
          appUsers: [],
          apiKeys: [],
        });

        const db = fakeDb({
          flows: [flowRow("flow_real_a", "Flujo real A", CLIENT_A), flowRow("flow_real_b", "Flujo real B", CLIENT_B)],
          flow_types: [
            {
              id: "ftype_a",
              client_id: CLIENT_A,
              name: "Tipo A",
              description: null,
              created_at: "2025-01-01T00:00:00.000Z",
              updated_at: "2025-01-01T00:00:00.000Z",
            },
          ],
        });

        const snap = await loadClientAppStateSnapshot(CLIENT_A, db);
        expect(snap.flows.map((f) => f.name)).toEqual(["Flujo real A"]);
        expect(snap.flowTypes.map((t) => t.name)).toEqual(["Tipo A"]);
        expect(Object.values(snap.flowClientById)).toEqual([CLIENT_A]);
      } finally {
        replaceMemoryState(saved);
      }
    });
  });

  test("UC-EXPORT-SUPABASE-ISOLATION — snapshot never includes another client's rows", async () => {
    const db = fakeDb({
      flows: [flowRow("flow_a", "Solo A", CLIENT_A), flowRow("flow_b", "Solo B", CLIENT_B)],
      entities: [
        { id: "ent_a", client_id: CLIENT_A, name: "Ent A", created_at: "", updated_at: "" },
        { id: "ent_b", client_id: CLIENT_B, name: "Ent B", created_at: "", updated_at: "" },
      ],
    });
    const snap = await loadClientAppStateSnapshot(CLIENT_A, db);
    expect(snap.flows.map((f) => f.id)).toEqual(["flow_a"]);
    expect(snap.entities.map((e) => e.id)).toEqual(["ent_a"]);
  });
});