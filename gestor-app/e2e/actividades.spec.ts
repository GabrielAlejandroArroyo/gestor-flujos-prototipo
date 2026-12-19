import { expect, test } from "@playwright/test";
import { loginAsLuna, openCatalog } from "./helpers";

async function openActividades(page: import("@playwright/test").Page): Promise<void> {
  await loginAsLuna(page);
  await page.goto("/catalogo/actividades");
  await expect(page.getByRole("heading", { name: "Catálogo de actividades" })).toBeVisible();
  await expect(page.getByTestId("activities-table")).toBeVisible({ timeout: 45_000 });
}

test("UC-ACTIVIDADES-LISTA — Ver actividades del cliente en el catálogo", async ({ page }) => {
  await openActividades(page);
  await expect(page.getByText(/falta portar|se portará|127\.0\.0\.1:8765/i)).toHaveCount(0);
  await expect(page.getByText(/reutilizar actividades/i).first()).toBeVisible();
  await expect(page.getByTestId("activities-table").locator("tbody tr")).not.toHaveCount(0);
  await expect(page.getByTestId("activities-table").getByText("User Task").first()).toBeVisible();
});

test("UC-ACTIVIDADES-BUSCAR — Filtrar actividades por texto", async ({ page }) => {
  await openActividades(page);
  await page.getByTestId("activities-search").fill("supervisor");
  await expect(
    page.getByTestId("activities-table").getByText(/Revisi.n del supervisor/i).first(),
  ).toBeVisible();
});

test("UC-ACTIVIDADES-REUSE — Usar una actividad en un flujo borrador", async ({ page }) => {
  await openCatalog(page);

  const typeSelect = page.getByTestId("catalog-new-type");
  const firstValue = await typeSelect.locator("option").first().getAttribute("value");
  expect(firstValue).toBeTruthy();
  await typeSelect.selectOption(firstValue!);
  await page.getByTestId("catalog-new").click();
  await expect(page).toHaveURL(/\/diseno\/flow_/);
  const draftUrl = page.url();
  const draftId = draftUrl.split("/diseno/")[1]?.split(/[?#]/)[0];
  expect(draftId).toBeTruthy();

  await page.getByTestId("designer-flow-name").fill(`Borrador actividades ${Date.now()}`);
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByRole("button", { name: "Guardar" })).toBeDisabled({ timeout: 15_000 });

  await page.goto("/catalogo/actividades");
  await expect(page.getByTestId("activities-table")).toBeVisible({ timeout: 45_000 });
  await page.getByTestId("activities-target-draft").selectOption(draftId!);

  const reuseButtons = page.getByTestId("activities-reuse");
  await expect(reuseButtons.first()).toBeVisible();
  await reuseButtons.first().click();
  await expect(page.getByTestId("activities-message")).toContainText(/Se agregó/i);
  await page.getByTestId("activities-open-draft").click();
  await expect(page).toHaveURL(new RegExp(`/diseno/${draftId}`));

  const flowRes = await page.request.get(`/api/flows/${draftId}`);
  expect(flowRes.ok()).toBeTruthy();
  const flowJson = (await flowRes.json()) as {
    flow?: { nodes?: Array<{ name?: string; kind?: string }> };
  };
  const nodes = flowJson.flow?.nodes ?? [];
  expect(nodes.length).toBeGreaterThan(3);
  const reusable = nodes.filter((n) => n.kind === "manual" || n.kind === "automatica" || n.kind === "gateway");
  expect(reusable.length).toBeGreaterThan(1);
});
