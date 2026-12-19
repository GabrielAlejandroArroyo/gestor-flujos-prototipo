import { expect, test } from "@playwright/test";
import { DEMO_API_KEY_A, DEMO_API_KEY_B } from "../src/lib/auth/demo-api-keys";

async function loginApi(
  request: import("@playwright/test").APIRequestContext,
  username: string,
  password: string,
): Promise<void> {
  const res = await request.post("/api/auth/login", { data: { username, password } });
  expect(res.ok(), await res.text()).toBeTruthy();
}

function apiKeyHeaders(token: string): Record<string, string> {
  return { Authorization: `Bearer ${token}` };
}

test.describe("API externa (#16)", () => {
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

  test("UC-EXT-QUERY — herramienta autorizada consulta el estado del flujo", async ({
    request,
  }) => {
    const res = await request.get("/api/flows/flow_exclusive_a", {
      headers: apiKeyHeaders(DEMO_API_KEY_A),
    });
    expect(res.status(), await res.text()).toBe(200);
    const json = (await res.json()) as {
      flow?: { id?: string; name?: string; status?: string };
    };
    expect(json.flow?.id).toBe("flow_exclusive_a");
    expect(json.flow?.name).toBe("Flujo exclusivo A");
    expect(json.flow?.status).toBe("listo");
  });

  test("UC-EXT-START — al iniciar con clave, el cliente la ve en gestión", async ({
    request,
  }) => {
    await loginApi(request, "tenant_a", "1234");
    const draftRes = await request.post("/api/flows", {
      data: { name: `Flujo externo ${Date.now()}`, type: "General" },
    });
    expect(draftRes.status(), await draftRes.text()).toBe(201);
    const draft = ((await draftRes.json()) as { flow: { id: string } }).flow;
    expect((await request.post(`/api/flows/${draft.id}/activate`)).status()).toBe(200);
    await request.post("/api/auth/logout");

    const startRes = await request.post("/api/engine/start", {
      headers: {
        ...apiKeyHeaders(DEMO_API_KEY_A),
        "Content-Type": "application/json",
      },
      data: { flowId: draft.id, inputValues: {} },
    });
    expect(startRes.status(), await startRes.text()).toBe(201);
    const started = (await startRes.json()) as {
      instance?: { id?: string; flowId?: string; status?: string };
    };
    const instanceId = started.instance?.id;
    expect(instanceId).toBeTruthy();
    expect(started.instance?.flowId).toBe(draft.id);

    const byId = await request.get(`/api/instances/${instanceId}`, {
      headers: apiKeyHeaders(DEMO_API_KEY_A),
    });
    expect(byId.status(), await byId.text()).toBe(200);
    const byIdJson = (await byId.json()) as { instance?: { id?: string; status?: string } };
    expect(byIdJson.instance?.id).toBe(instanceId);

    await loginApi(request, "tenant_a", "1234");
    const listRes = await request.get("/api/instances");
    expect(listRes.ok(), await listRes.text()).toBeTruthy();
    const listJson = (await listRes.json()) as { instances?: Array<{ id?: string }> };
    const ids = (listJson.instances ?? []).map((i) => i.id);
    expect(ids).toContain(instanceId);
  });

  test("UC-EXT-DENY — sin permiso no ve datos de ese cliente", async ({ request }) => {
    await request.post("/api/auth/logout");

    const noKey = await request.get("/api/flows/flow_exclusive_a");
    expect(noKey.status()).toBe(401);

    const badKey = await request.get("/api/flows/flow_exclusive_a", {
      headers: apiKeyHeaders("gf_token_invalido_xxx"),
    });
    expect(badKey.status()).toBe(401);

    const otherClient = await request.get("/api/flows/flow_exclusive_a", {
      headers: apiKeyHeaders(DEMO_API_KEY_B),
    });
    expect(otherClient.status()).toBe(404);
    const otherJson = (await otherClient.json()) as { flow?: unknown; error?: string };
    expect(otherJson.flow).toBeUndefined();

    const listB = await request.get("/api/flows", {
      headers: apiKeyHeaders(DEMO_API_KEY_B),
    });
    expect(listB.ok(), await listB.text()).toBeTruthy();
    const listJson = (await listB.json()) as { flows?: Array<{ name?: string }> };
    const names = (listJson.flows ?? []).map((f) => f.name);
    expect(names).toContain("Flujo exclusivo B");
    expect(names).not.toContain("Flujo exclusivo A");

    const startB = await request.post("/api/engine/start", {
      headers: {
        ...apiKeyHeaders(DEMO_API_KEY_B),
        "Content-Type": "application/json",
      },
      data: { flowId: "flow_exclusive_a", inputValues: {} },
    });
    expect(startB.status()).toBe(404);
  });
});
