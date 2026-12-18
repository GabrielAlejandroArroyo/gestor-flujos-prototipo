import { expect, test, type APIRequestContext } from "@playwright/test";
import { flowStatusLabel } from "../src/lib/flow-lifecycle";

type ApiFlow = {
  id: string;
  status: string;
  version: number | null;
  lineageId?: string;
  supersedesFlowId?: string | null;
  name: string;
};

async function loginApi(request: APIRequestContext, username: string): Promise<void> {
  await request.post("/api/auth/logout");
  const res = await request.post("/api/auth/login", { data: { username, password: "1234" } });
  expect(res.ok(), await res.text()).toBeTruthy();
}

async function createDraft(request: APIRequestContext, data: Record<string, unknown>): Promise<ApiFlow> {
  const res = await request.post("/api/flows", { data });
  expect(res.status(), await res.text()).toBe(201);
  return ((await res.json()) as { flow: ApiFlow }).flow;
}

async function getFlow(request: APIRequestContext, flowId: string): Promise<ApiFlow> {
  const res = await request.get(`/api/flows/${flowId}`);
  expect(res.ok(), await res.text()).toBeTruthy();
  return ((await res.json()) as { flow: ApiFlow }).flow;
}

test.describe("Flow lifecycle (API)", () => {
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

  test("UC-LIFE-CONFIRM — confirmed draft is listo v1 and runnable; incomplete draft is rejected", async ({
    request,
  }) => {
    await loginApi(request, "tenant_a");

    const incomplete = await createDraft(request, { name: `Incompleto ${Date.now()}`, nodes: [] });
    const badActivate = await request.post(`/api/flows/${incomplete.id}/activate`);
    expect(badActivate.status()).toBe(400);
    expect(((await badActivate.json()) as { error: string }).error).toMatch(/Start Event/);
    expect((await getFlow(request, incomplete.id)).status).toBe("borrador");

    const draft = await createDraft(request, { name: `Confirmable ${Date.now()}` });
    const activate = await request.post(`/api/flows/${draft.id}/activate`);
    expect(activate.status(), await activate.text()).toBe(200);

    const published = await getFlow(request, draft.id);
    expect(published.status).toBe("listo");
    expect(published.version).toBe(1);

    const ready = await request.get("/api/flows?readyOnly=1");
    const readyIds = ((await ready.json()) as { flows: ApiFlow[] }).flows.map((f) => f.id);
    expect(readyIds).toContain(draft.id);

    const start = await request.post("/api/engine/start", {
      data: { flowId: draft.id, inputValues: {} },
    });
    expect(start.status(), await start.text()).toBe(201);
  });

  test("UC-LIFE-VERSION — listo is not editable; publishing v2 supersedes v1", async ({ request }) => {
    await loginApi(request, "tenant_a");

    const v1 = await createDraft(request, { name: `Versionable ${Date.now()}` });
    expect((await request.post(`/api/flows/${v1.id}/activate`)).status()).toBe(200);

    const patch = await request.patch(`/api/flows/${v1.id}`, { data: { name: "Cambio directo" } });
    expect(patch.status()).toBe(400);
    expect((await getFlow(request, v1.id)).name).toBe(v1.name);

    const versionRes = await request.post(`/api/flows/${v1.id}/version`);
    expect(versionRes.status(), await versionRes.text()).toBe(201);
    const v2 = ((await versionRes.json()) as { flow: ApiFlow }).flow;
    expect(v2.id).not.toBe(v1.id);
    expect(v2.status).toBe("borrador");
    expect(v2.lineageId).toBe(v1.id);

    const v1AfterVersion = await getFlow(request, v1.id);
    expect(v1AfterVersion.status).toBe("listo");
    expect(v1AfterVersion.version).toBe(1);

    const secondVersion = await request.post(`/api/flows/${v1.id}/version`);
    expect(secondVersion.status()).toBe(400);
    expect(((await secondVersion.json()) as { existingDraftId?: string }).existingDraftId).toBe(v2.id);

    const publishV2 = await request.post(`/api/flows/${v2.id}/activate`);
    expect(publishV2.status(), await publishV2.text()).toBe(200);

    const v2Published = await getFlow(request, v2.id);
    expect(v2Published.status).toBe("listo");
    expect(v2Published.version).toBe(2);

    const v1Superseded = await getFlow(request, v1.id);
    expect(v1Superseded.status).toBe("deprecado");
    expect(flowStatusLabel(v1Superseded.status)).toBe("Reemplazada");

    const ready = await request.get("/api/flows?readyOnly=1");
    const readyIds = ((await ready.json()) as { flows: ApiFlow[] }).flows.map((f) => f.id);
    expect(readyIds).toContain(v2.id);
    expect(readyIds).not.toContain(v1.id);
  });

  test("UC-LIFE-CREATE-ID — creating a flow with an existing id never overwrites a listo flow", async ({
    request,
  }) => {
    await loginApi(request, "tenant_a");
    const v1 = await createDraft(request, { name: `Protegido ${Date.now()}` });
    expect((await request.post(`/api/flows/${v1.id}/activate`)).status()).toBe(200);

    const created = await createDraft(request, { id: v1.id, name: "Intento pisar" });
    expect(created.id).not.toBe(v1.id);

    const v1After = await getFlow(request, v1.id);
    expect(v1After.status).toBe("listo");
    expect(v1After.name).toBe(v1.name);

    const invalid = await request.post("/api/flows", { data: { name: "Sin nodos", nodes: null } });
    expect(invalid.status()).toBe(400);
  });

  test("UC-LIFE-TENANT — another tenant cannot confirm or version a flow", async ({ request }) => {
    await loginApi(request, "tenant_a");
    const draftA = await createDraft(request, { name: `Draft A ${Date.now()}` });
    const listoA = await createDraft(request, { name: `Listo A ${Date.now()}` });
    expect((await request.post(`/api/flows/${listoA.id}/activate`)).status()).toBe(200);

    await loginApi(request, "tenant_b");
    const foreignActivate = await request.post(`/api/flows/${draftA.id}/activate`);
    expect([400, 404]).toContain(foreignActivate.status());
    const foreignVersion = await request.post(`/api/flows/${listoA.id}/version`);
    expect([400, 404]).toContain(foreignVersion.status());

    await loginApi(request, "tenant_a");
    const draftAfter = await getFlow(request, draftA.id);
    expect(draftAfter.status).toBe("borrador");
    expect(draftAfter.version).toBeNull();
    const listoAfter = await getFlow(request, listoA.id);
    expect(listoAfter.status).toBe("listo");
    const flowsA = ((await (await request.get("/api/flows")).json()) as { flows: ApiFlow[] }).flows;
    expect(flowsA.filter((f) => f.lineageId === listoA.id).map((f) => f.id)).toEqual([listoA.id]);
  });
});
