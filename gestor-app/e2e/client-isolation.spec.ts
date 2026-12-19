import { expect, test } from "@playwright/test";

async function loginApi(
  request: import("@playwright/test").APIRequestContext,
  username: string,
  password: string,
): Promise<void> {
  const res = await request.post("/api/auth/login", { data: { username, password } });
  expect(res.ok(), await res.text()).toBeTruthy();
}

test.describe("Client isolation (API)", () => {
  test.beforeAll(async ({ request }) => {
    const res = await request.post("/api/data/import", {
      data: { useE2eTwoClientsFixture: true },
    });
    expect(res.ok(), await res.text()).toBeTruthy();
  });

  test.afterAll(async ({ request }) => {
    const res = await request.post("/api/data/import", {
      data: { useTestingBootstrap: true },
    });
    expect(res.ok(), await res.text()).toBeTruthy();
  });

  test("UC-ISO-FLOWS — each tenant sees only own flows", async ({ request }) => {
    await loginApi(request, "tenant_a", "1234");
    const resA = await request.get("/api/flows");
    expect(resA.ok()).toBeTruthy();
    const jsonA = (await resA.json()) as { flows?: Array<{ id?: string; name?: string }> };
    const namesA = (jsonA.flows ?? []).map((f) => f.name);
    expect(namesA).toContain("Flujo exclusivo A");
    expect(namesA).not.toContain("Flujo exclusivo B");

    await request.post("/api/auth/logout");

    await loginApi(request, "tenant_b", "1234");
    const resB = await request.get("/api/flows");
    expect(resB.ok()).toBeTruthy();
    const jsonB = (await resB.json()) as { flows?: Array<{ id?: string; name?: string }> };
    const namesB = (jsonB.flows ?? []).map((f) => f.name);
    expect(namesB).toContain("Flujo exclusivo B");
    expect(namesB).not.toContain("Flujo exclusivo A");
  });

  test("UC-ISO-MASTERS — master definitions are tenant-scoped", async ({ request }) => {
    await loginApi(request, "tenant_a", "1234");
    const resA = await request.get("/api/master-definitions");
    expect(resA.ok()).toBeTruthy();
    const jsonA = (await resA.json()) as { definitions?: Array<{ name?: string }> };
    const namesA = (jsonA.definitions ?? []).map((d) => d.name);
    expect(namesA).toContain("Maestro exclusivo A");
    expect(namesA).not.toContain("Maestro exclusivo B");

    await request.post("/api/auth/logout");

    await loginApi(request, "tenant_b", "1234");
    const resB = await request.get("/api/master-definitions");
    expect(resB.ok()).toBeTruthy();
    const jsonB = (await resB.json()) as { definitions?: Array<{ name?: string }> };
    const namesB = (jsonB.definitions ?? []).map((d) => d.name);
    expect(namesB).toContain("Maestro exclusivo B");
    expect(namesB).not.toContain("Maestro exclusivo A");
  });

  test("UC-ISO-MAESTROS-CRUD — otro cliente no ve tipos, entidades ni registros", async ({
    request,
  }) => {
    const stamp = Date.now();
    const typeName = `Tipo aislado A ${stamp}`;
    const entityName = `Entidad aislada A ${stamp}`;
    const definitionName = `Definición aislada A ${stamp}`;
    const recordName = `Registro aislado A ${stamp}`;

    await loginApi(request, "tenant_a", "1234");

    const typeRes = await request.post("/api/flow-types", { data: { name: typeName } });
    expect(typeRes.status(), await typeRes.text()).toBe(201);

    const entityRes = await request.post("/api/entities", { data: { name: entityName } });
    expect(entityRes.status(), await entityRes.text()).toBe(201);
    const entity = ((await entityRes.json()) as { entity: { id: string } }).entity;

    const defRes = await request.post("/api/master-definitions", {
      data: { name: definitionName, entityIds: [entity.id] },
    });
    expect(defRes.status(), await defRes.text()).toBe(201);
    const definition = ((await defRes.json()) as { definition: { id: string } }).definition;

    const recordRes = await request.post("/api/master-records", {
      data: { definitionId: definition.id, values: { nombre: recordName } },
    });
    expect(recordRes.status(), await recordRes.text()).toBe(201);

    const typesA = ((await (await request.get("/api/flow-types")).json()) as {
      flowTypes: Array<{ name?: string }>;
    }).flowTypes.map((t) => t.name);
    expect(typesA).toContain(typeName);

    const entitiesA = ((await (await request.get("/api/entities")).json()) as {
      entities: Array<{ payload?: { name?: string } }>;
    }).entities.map((e) => e.payload?.name);
    expect(entitiesA).toContain(entityName);

    const recordsA = ((await (await request.get("/api/master-records")).json()) as {
      records: Array<{ values?: { nombre?: string } }>;
    }).records.map((r) => r.values?.nombre);
    expect(recordsA).toContain(recordName);

    await request.post("/api/auth/logout");
    await loginApi(request, "tenant_b", "1234");

    const typesB = ((await (await request.get("/api/flow-types")).json()) as {
      flowTypes: Array<{ name?: string }>;
    }).flowTypes.map((t) => t.name);
    expect(typesB).not.toContain(typeName);

    const entitiesB = ((await (await request.get("/api/entities")).json()) as {
      entities: Array<{ payload?: { name?: string } }>;
    }).entities.map((e) => e.payload?.name);
    expect(entitiesB).not.toContain(entityName);

    const defsB = ((await (await request.get("/api/master-definitions")).json()) as {
      definitions: Array<{ name?: string }>;
    }).definitions.map((d) => d.name);
    expect(defsB).not.toContain(definitionName);

    const recordsB = ((await (await request.get("/api/master-records")).json()) as {
      records: Array<{ values?: { nombre?: string } }>;
    }).records.map((r) => r.values?.nombre);
    expect(recordsB).not.toContain(recordName);
  });

  test("UC-ISO-ACTIVIDADES — otro cliente no ve ni reutiliza mis actividades", async ({
    request,
  }) => {
    const stamp = Date.now();
    const activityName = `Tarea aislada A ${stamp}`;

    await loginApi(request, "tenant_a", "1234");

    const listA0 = await request.get("/api/activities");
    expect(listA0.ok(), await listA0.text()).toBeTruthy();
    const actA0 = (await listA0.json()) as {
      activities?: Array<{ name?: string; sourceFlowName?: string; sourceFlowId?: string; sourceNodeId?: string }>;
    };
    const flowNamesA0 = (actA0.activities ?? []).map((a) => a.sourceFlowName);
    expect(flowNamesA0).toContain("Flujo exclusivo A");
    expect(flowNamesA0).not.toContain("Flujo exclusivo B");

    const draftRes = await request.post("/api/flows", {
      data: {
        name: `Borrador actividades A ${stamp}`,
        type: "General",
        nodes: [
          { id: "iso_start", kind: "inicio", name: "Inicio", x: 0, y: 0, usedParamIds: [] },
          {
            id: "iso_task",
            kind: "manual",
            name: activityName,
            x: 200,
            y: 0,
            usedParamIds: [],
          },
          { id: "iso_end", kind: "fin", name: "Fin", x: 400, y: 0, usedParamIds: [] },
        ],
        transitions: [
          { id: "iso_tr1", fromId: "iso_start", toId: "iso_task", condition: "siempre" },
          { id: "iso_tr2", fromId: "iso_task", toId: "iso_end", condition: "siempre" },
        ],
      },
    });
    expect(draftRes.status(), await draftRes.text()).toBe(201);
    const draftA = ((await draftRes.json()) as { flow: { id: string } }).flow;

    const listA = await request.get("/api/activities");
    expect(listA.ok()).toBeTruthy();
    const actA = ((await listA.json()) as {
      activities: Array<{
        name?: string;
        sourceFlowId?: string;
        sourceNodeId?: string;
        sourceFlowName?: string;
      }>;
    }).activities;
    const isolated = actA.find((a) => a.name === activityName);
    expect(isolated).toBeTruthy();
    expect(isolated?.sourceFlowId).toBe(draftA.id);

    await request.post("/api/auth/logout");
    await loginApi(request, "tenant_b", "1234");

    const listB = await request.get("/api/activities");
    expect(listB.ok()).toBeTruthy();
    const actB = ((await listB.json()) as {
      activities: Array<{ name?: string; sourceFlowName?: string }>;
    }).activities;
    expect(actB.map((a) => a.name)).not.toContain(activityName);
    expect(actB.map((a) => a.sourceFlowName)).not.toContain("Flujo exclusivo A");
    expect(actB.map((a) => a.sourceFlowName)).toContain("Flujo exclusivo B");

    const draftBRes = await request.post("/api/flows", {
      data: { name: `Borrador B ${stamp}`, type: "General" },
    });
    expect(draftBRes.status(), await draftBRes.text()).toBe(201);
    const draftB = ((await draftBRes.json()) as { flow: { id: string } }).flow;

    const reuseB = await request.post("/api/activities/reuse", {
      data: {
        sourceFlowId: draftA.id,
        sourceNodeId: isolated!.sourceNodeId,
        targetFlowId: draftB.id,
      },
    });
    expect(reuseB.status()).toBe(404);
  });

  test("UC-ISO-UNAUTH — flows API requires session", async ({ request }) => {
    await request.post("/api/auth/logout");
    const res = await request.get("/api/flows");
    expect(res.status()).toBe(401);
  });

  test("UC-FLOW-NAME-PATCH — rejects whitespace-only name", async ({ request }) => {
    await loginApi(request, "tenant_a", "1234");
    const createRes = await request.post("/api/flows", {
      data: { name: "Nuevo flujo", type: "General" },
    });
    expect(createRes.ok(), await createRes.text()).toBeTruthy();
    const created = (await createRes.json()) as { flow?: { id?: string } };
    const flowId = created.flow?.id;
    expect(flowId).toBeTruthy();

    const patchRes = await request.patch(`/api/flows/${flowId}`, { data: { name: "   " } });
    expect(patchRes.status(), await patchRes.text()).toBe(400);
    const patchJson = (await patchRes.json()) as { error?: string };
    expect(patchJson.error).toMatch(/vacío/i);
  });

  test("UC-ISO-NEW-NAMED-FLOW — tenant B does not see tenant A newly saved name", async ({
    request,
  }) => {
    await loginApi(request, "tenant_a", "1234");
    const createRes = await request.post("/api/flows", {
      data: { name: "Nuevo flujo", type: "General" },
    });
    expect(createRes.ok(), await createRes.text()).toBeTruthy();
    const created = (await createRes.json()) as { flow?: { id?: string } };
    const flowId = created.flow?.id;
    expect(flowId).toBeTruthy();

    const uniqueName = `Flujo aislado A ${Date.now()}`;
    const patchRes = await request.patch(`/api/flows/${flowId}`, { data: { name: uniqueName } });
    expect(patchRes.ok(), await patchRes.text()).toBeTruthy();

    await request.post("/api/auth/logout");

    await loginApi(request, "tenant_b", "1234");
    const resB = await request.get("/api/flows");
    expect(resB.ok()).toBeTruthy();
    const jsonB = (await resB.json()) as { flows?: Array<{ name?: string }> };
    const namesB = (jsonB.flows ?? []).map((f) => f.name);
    expect(namesB).not.toContain(uniqueName);
  });

  test("UC-ISO-INSTANCES — another client cannot list, view or resolve the instance", async ({
    request,
  }) => {
    await loginApi(request, "tenant_a", "1234");
    const draftRes = await request.post("/api/flows", {
      data: { name: `Instancia aislada ${Date.now()}` },
    });
    expect(draftRes.status(), await draftRes.text()).toBe(201);
    const draft = ((await draftRes.json()) as { flow: { id: string } }).flow;
    expect((await request.post(`/api/flows/${draft.id}/activate`)).status()).toBe(200);

    const startRes = await request.post("/api/engine/start", {
      data: { flowId: draft.id, inputValues: {} },
    });
    expect(startRes.status(), await startRes.text()).toBe(201);
    const instance = ((await startRes.json()) as { instance: { id: string; status: string } })
      .instance;
    expect(instance.id).toBeTruthy();

    const listA = await request.get("/api/instances");
    expect(listA.ok()).toBeTruthy();
    const idsA = ((await listA.json()) as { instances: Array<{ id: string }> }).instances.map(
      (i) => i.id,
    );
    expect(idsA).toContain(instance.id);

    await request.post("/api/auth/logout");
    await loginApi(request, "tenant_b", "1234");

    const listB = await request.get("/api/instances");
    expect(listB.ok()).toBeTruthy();
    const idsB = ((await listB.json()) as { instances: Array<{ id: string }> }).instances.map(
      (i) => i.id,
    );
    expect(idsB).not.toContain(instance.id);

    const resolveB = await request.post("/api/engine/resolve", {
      data: { instanceId: instance.id, kind: "automatica" },
    });
    expect(resolveB.status()).toBe(404);
  });
});