import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { fillVisibleInputs, loginAsLuna } from "./helpers";

async function loginApi(
  request: APIRequestContext,
  username: string,
  password: string,
): Promise<void> {
  const res = await request.post("/api/auth/login", { data: { username, password } });
  expect(res.ok(), await res.text()).toBeTruthy();
}

async function openReporte(page: Page): Promise<void> {
  await loginAsLuna(page);
  await page.goto("/reporte");
  await expect(page.getByRole("heading", { name: "Reportes" })).toBeVisible();
  await expect(page.getByTestId("reporte-root")).toBeVisible({ timeout: 45_000 });
}

async function selectApprovalFlow(page: Page): Promise<void> {
  const select = page.getByTestId("gestion-flow-select");
  await expect(select).toBeVisible();
  const option = select.locator("option", { hasText: /Aprobaci.n de gasto/i }).first();
  await expect(option).toBeAttached();
  const value = await option.getAttribute("value");
  expect(value).toBeTruthy();
  await select.selectOption(value!);
}

test("UC-REPORTE-AUDIT — Leer la auditoría de maestros", async ({ page }) => {
  await openReporte(page);
  await expect(page.getByRole("heading", { name: "Cambios en maestros" })).toBeVisible();
  const table = page.getByTestId("reporte-audit-table");
  await expect(table.getByRole("columnheader", { name: "Fecha" })).toBeVisible();
  await expect(table.getByRole("columnheader", { name: "Acción" })).toBeVisible();
});

test("UC-REPORTE-INSTANCIA — Cuando terminé una instancia, el reporte la muestra", async ({
  page,
}) => {
  await loginAsLuna(page);
  await page.goto("/gestion");
  await expect(page.getByTestId("gestion-start")).toBeVisible({ timeout: 45_000 });
  await selectApprovalFlow(page);
  await fillVisibleInputs(page);
  await page.getByTestId("gestion-start").click();
  await expect(page.getByTestId("instance-card").first()).toBeVisible({ timeout: 15_000 });
  await page.getByTestId("resolve-accept").click();
  await expect(page.getByTestId("instance-finished-status")).toContainText(/Completada/i);

  const card = page.getByTestId("instance-card").first();
  const instanceId = await card.getAttribute("data-instance-id");
  expect(instanceId).toBeTruthy();
  const flowName = await card.locator("strong").innerText();

  await page.goto("/reporte");
  await expect(page.getByTestId("reporte-instancias")).toBeVisible({ timeout: 45_000 });
  const row = page.locator(`[data-testid="reporte-instance-row"][data-instance-id="${instanceId}"]`);
  await expect(row).toBeVisible();
  await expect(row.getByTestId("reporte-instance-flow")).toContainText(flowName);
  await expect(row.getByTestId("reporte-instance-status")).toContainText(/Completada/i);
});

test("UC-REPORTE-MAESTRO — Cuando cambié un maestro, el reporte muestra ese cambio", async ({
  page,
}) => {
  await loginAsLuna(page);
  await page.goto("/maestros");
  await expect(page.getByTestId("flow-type-name")).toBeVisible({ timeout: 45_000 });

  const typeName = `Tipo reporte ${Date.now()}`;
  await page.getByTestId("flow-type-name").fill(typeName);
  await page.getByTestId("flow-type-add").click();
  await expect(page.getByTestId("flow-type-list").getByText(typeName, { exact: true })).toBeVisible();

  await page.goto("/reporte");
  await expect(page.getByTestId("reporte-maestros")).toBeVisible({ timeout: 45_000 });
  const row = page
    .getByTestId("reporte-audit-row")
    .filter({ hasText: typeName })
    .first();
  await expect(row).toBeVisible();
  await expect(row.getByTestId("reporte-audit-area")).toContainText(/Tipo de flujo/i);
  await expect(row.getByTestId("reporte-audit-action")).toContainText(/Alta/i);
});

test.describe("Reporte isolation (API)", () => {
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

  test("UC-REPORTE-ISO — Cuando entra otro cliente, su reporte no mezcla estos datos", async ({
    request,
  }) => {
    const stamp = Date.now();
    const typeName = `Tipo reporte A ${stamp}`;

    await loginApi(request, "tenant_a", "1234");

    const typeRes = await request.post("/api/flow-types", { data: { name: typeName } });
    expect(typeRes.status(), await typeRes.text()).toBe(201);

    const draftRes = await request.post("/api/flows", {
      data: { name: `Flujo reporte A ${stamp}` },
    });
    expect(draftRes.status(), await draftRes.text()).toBe(201);
    const draft = ((await draftRes.json()) as { flow: { id: string; name: string } }).flow;
    expect((await request.post(`/api/flows/${draft.id}/activate`)).status()).toBe(200);

    const startRes = await request.post("/api/engine/start", {
      data: { flowId: draft.id, inputValues: {} },
    });
    expect(startRes.status(), await startRes.text()).toBe(201);
    const instance = ((await startRes.json()) as { instance: { id: string; status: string } })
      .instance;
    // Starter graph (inicio → automática → fin) completes on start.
    expect(instance.status).toBe("completada");

    const auditA = await request.get("/api/master-audit?limit=50");
    expect(auditA.ok()).toBeTruthy();
    const labelsA = ((await auditA.json()) as { audit: Array<{ label?: string }> }).audit.map(
      (r) => r.label,
    );
    expect(labelsA).toContain(typeName);

    const instancesA = await request.get("/api/instances");
    expect(instancesA.ok()).toBeTruthy();
    const idsA = ((await instancesA.json()) as { instances: Array<{ id: string }> }).instances.map(
      (i) => i.id,
    );
    expect(idsA).toContain(instance.id);

    await request.post("/api/auth/logout");
    await loginApi(request, "tenant_b", "1234");

    const auditB = await request.get("/api/master-audit?limit=50");
    expect(auditB.ok()).toBeTruthy();
    const labelsB = ((await auditB.json()) as { audit: Array<{ label?: string }> }).audit.map(
      (r) => r.label,
    );
    expect(labelsB).not.toContain(typeName);

    const instancesB = await request.get("/api/instances");
    expect(instancesB.ok()).toBeTruthy();
    const idsB = ((await instancesB.json()) as { instances: Array<{ id: string }> }).instances.map(
      (i) => i.id,
    );
    expect(idsB).not.toContain(instance.id);
  });
});
