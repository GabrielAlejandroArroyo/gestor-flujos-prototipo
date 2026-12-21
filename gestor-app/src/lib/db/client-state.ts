import type { MockAppState } from "./memory-full-state";

/** Copy of `state` with every row owned by `clientId`; incoming client ids are never trusted. */
export function stampClient(state: MockAppState, clientId: string): MockAppState {
  const own = <T extends { client_id: string }>(rows: T[]): T[] =>
    rows.map((r) => ({ ...r, client_id: clientId }));
  return {
    clients: [],
    flows: state.flows.map((f) => ({ ...f })),
    flowClientById: Object.fromEntries(state.flows.map((f) => [f.id, clientId])),
    instances: state.instances.map((i) => ({ ...i })),
    flowTypes: own(state.flowTypes),
    entities: own(state.entities),
    masterDefinitions: own(state.masterDefinitions),
    masterRecords: own(state.masterRecords),
    masterAudit: own(state.masterAudit),
    appUsers: own(state.appUsers),
    apiKeys: own(state.apiKeys ?? []),
  };
}

export function sliceAppStateForClient(state: MockAppState, clientId: string): MockAppState {
  const flowIds = new Set(
    state.flows.filter((f) => state.flowClientById[f.id] === clientId).map((f) => f.id),
  );
  const clientUserIds = new Set(
    state.appUsers.filter((u) => u.client_id === clientId).map((u) => u.id),
  );
  const masterDefIds = new Set(
    state.masterDefinitions.filter((d) => d.client_id === clientId).map((d) => d.id),
  );
  const masterRecIds = new Set(
    state.masterRecords.filter((r) => r.client_id === clientId).map((r) => r.id),
  );
  const entityIds = new Set(state.entities.filter((e) => e.client_id === clientId).map((e) => e.id));
  const flowTypeIds = new Set(
    state.flowTypes.filter((ft) => ft.client_id === clientId).map((ft) => ft.id),
  );

  const flowClientById: Record<string, string> = {};
  for (const id of flowIds) {
    flowClientById[id] = clientId;
  }

  return {
    clients: state.clients.filter((c) => c.id === clientId),
    flows: state.flows.filter((f) => flowIds.has(f.id)),
    flowClientById,
    instances: state.instances.filter((i) => flowIds.has(i.flowId)),
    flowTypes: state.flowTypes.filter((ft) => ft.client_id === clientId),
    entities: state.entities.filter((e) => e.client_id === clientId),
    masterDefinitions: state.masterDefinitions.filter((d) => d.client_id === clientId),
    masterRecords: state.masterRecords.filter((r) => r.client_id === clientId),
    masterAudit: state.masterAudit.filter((a) => {
      if (a.client_id) return a.client_id === clientId;
      return (
        (a.user_id != null && clientUserIds.has(a.user_id)) ||
        (a.ref_id != null &&
          (masterDefIds.has(a.ref_id) ||
            masterRecIds.has(a.ref_id) ||
            entityIds.has(a.ref_id) ||
            flowTypeIds.has(a.ref_id)))
      );
    }),
    appUsers: state.appUsers.filter((u) => u.client_id === clientId),
    apiKeys: (state.apiKeys ?? []).filter((k) => k.client_id === clientId),
  };
}

export function mergeClientAppState(
  current: MockAppState,
  incoming: MockAppState,
  clientId: string,
): MockAppState {
  const inc = sliceAppStateForClient(incoming, clientId);

  const keepOtherFlow = (id: string) => current.flowClientById[id] !== clientId;
  const flows = [
    ...current.flows.filter((f) => keepOtherFlow(f.id)),
    ...inc.flows,
  ];
  const flowClientById: Record<string, string> = {};
  for (const f of current.flows) {
    if (keepOtherFlow(f.id)) flowClientById[f.id] = current.flowClientById[f.id];
  }
  Object.assign(flowClientById, inc.flowClientById);

  const keepOtherFlowIds = new Set(flows.map((f) => f.id));
  const instances = [
    ...current.instances.filter((i) => keepOtherFlow(i.flowId)),
    ...inc.instances.filter((i) => keepOtherFlowIds.has(i.flowId)),
  ];

  const mergeClients = [...current.clients.filter((c) => c.id !== clientId), ...inc.clients];

  const belongsToClientAudit = (a: (typeof current.masterAudit)[0]) => {
    if (a.client_id) return a.client_id === clientId;
    if (a.user_id) {
      const user = current.appUsers.find((u) => u.id === a.user_id);
      if (user?.client_id === clientId) return true;
    }
    if (a.ref_id) {
      if (current.masterDefinitions.some((d) => d.id === a.ref_id && d.client_id === clientId)) {
        return true;
      }
      if (current.masterRecords.some((r) => r.id === a.ref_id && r.client_id === clientId)) {
        return true;
      }
      if (current.entities.some((e) => e.id === a.ref_id && e.client_id === clientId)) {
        return true;
      }
      if (current.flowTypes.some((ft) => ft.id === a.ref_id && ft.client_id === clientId)) {
        return true;
      }
    }
    return false;
  };
  const otherAudit = current.masterAudit.filter((a) => !belongsToClientAudit(a));

  return {
    clients: mergeClients,
    flows,
    flowClientById,
    instances,
    flowTypes: [
      ...current.flowTypes.filter((ft) => ft.client_id !== clientId),
      ...inc.flowTypes,
    ],
    entities: [
      ...current.entities.filter((e) => e.client_id !== clientId),
      ...inc.entities,
    ],
    masterDefinitions: [
      ...current.masterDefinitions.filter((d) => d.client_id !== clientId),
      ...inc.masterDefinitions,
    ],
    masterRecords: [
      ...current.masterRecords.filter((r) => r.client_id !== clientId),
      ...inc.masterRecords,
    ],
    masterAudit: [...otherAudit, ...inc.masterAudit],
    appUsers: [
      ...current.appUsers.filter((u) => u.client_id !== clientId),
      ...inc.appUsers,
    ],
    apiKeys: [
      ...(current.apiKeys ?? []).filter((k) => k.client_id !== clientId),
      ...(inc.apiKeys ?? []),
    ],
  };
}