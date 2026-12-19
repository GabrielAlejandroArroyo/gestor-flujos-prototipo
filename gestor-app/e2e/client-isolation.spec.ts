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