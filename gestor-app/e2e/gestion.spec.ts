import { expect, test, type Page } from "@playwright/test";
import { fillVisibleInputs, loginAsLuna } from "./helpers";

async function openGestion(page: Page): Promise<void> {
  await loginAsLuna(page);
  await page.goto("/gestion");
  await expect(page.getByRole("heading", { name: "Instanciar flujo" })).toBeVisible();
  await expect(page.getByTestId("gestion-start")).toBeVisible({ timeout: 45_000 });
}

async function selectApprovalFlow(page: Page): Promise<void> {
  const select = page.getByTestId("gestion-flow-select");
  await expect(select).toBeVisible();
  // Bootstrap testing may use a mid-dot (·) instead of ó in "Aprobación".
  const option = select.locator("option", { hasText: /Aprobaci.n de gasto/i }).first();
  await expect(option).toBeAttached();
  const value = await option.getAttribute("value");
  expect(value).toBeTruthy();
  await select.selectOption(value!);
}

async function startSelectedFlow(page: Page): Promise<void> {
  await fillVisibleInputs(page);
  await page.getByTestId("gestion-start").click();
  await expect(page.getByTestId("instance-card").first()).toBeVisible({ timeout: 15_000 });
}

test("UC-GESTION-INICIAR — Instanciar un flujo listo", async ({ page }) => {
  await openGestion(page);
  await selectApprovalFlow(page);
  await startSelectedFlow(page);

  const card = page.getByTestId("instance-card").first();
  await expect(card.getByTestId("instance-pending-step")).toContainText(/Revisi.n del supervisor/i);
  await expect(page.getByTestId("current-activity")).toContainText(/Revisi.n del supervisor/i);
});

test("UC-GESTION-ACEPTAR — Resolver una user task aceptando", async ({ page }) => {
  await openGestion(page);
  await selectApprovalFlow(page);
  await startSelectedFlow(page);

  await page.getByTestId("resolve-accept").click();
  await expect(page.getByTestId("gestion-tab-completada")).toHaveClass(/is-active/);
  await expect(page.getByTestId("instance-finished-status")).toContainText(/Completada/i);
  await expect(page.getByTestId("instance-trace")).toBeVisible();
  await expect(page.getByTestId("trace-item").filter({ hasText: /aceptar/i }).first()).toBeVisible();
  await expect(page.getByTestId("trace-item").filter({ hasText: /End aprobado|Fin/i }).first()).toBeVisible();
});

test("UC-GESTION-RECHAZAR — Avanzar según decisión de rechazo", async ({ page }) => {
  await openGestion(page);
  await selectApprovalFlow(page);
  await startSelectedFlow(page);

  await page.getByTestId("resolve-reject").click();
  await expect(page.getByTestId("gestion-tab-cerrada_rechazo")).toHaveClass(/is-active/);
  await expect(page.getByTestId("instance-finished-status")).toContainText(/Cerrada por rechazo/i);
  await expect(page.getByTestId("instance-trace")).toBeVisible();
  await expect(page.getByTestId("trace-item").filter({ hasText: /rechazar/i }).first()).toBeVisible();
});

test("UC-GESTION-TRAZA — Ver la traza al terminar la instancia", async ({ page }) => {
  await openGestion(page);
  await selectApprovalFlow(page);
  await startSelectedFlow(page);
  await page.getByTestId("resolve-accept").click();

  await expect(page.getByTestId("instance-trace-panel")).toBeVisible();
  await expect(page.getByTestId("trace-item").filter({ hasText: /Instancia iniciada/i })).toBeVisible();
  await expect(page.getByTestId("trace-item").filter({ hasText: /Revisi.n del supervisor/i }).first()).toBeVisible();
  await expect(page.getByTestId("trace-item").filter({ hasText: /Gateway|Aprobado/i }).first()).toBeVisible();
  await expect(page.getByTestId("trace-item").filter({ hasText: /Registrar en sistema|Service Task|Autom/i }).first()).toBeVisible();
  await expect(page.getByTestId("trace-item").filter({ hasText: /End Event|End aprobado/i }).first()).toBeVisible();

  await page.getByTestId("gestion-tab-completada").click();
  await page.getByTestId("instance-card").first().click();
  await expect(page.getByTestId("instance-trace")).toBeVisible();
});

test("UC-GESTION-TABS — Filtrar instancias por estado", async ({ page }) => {
  await openGestion(page);
  await expect(page.getByTestId("gestion-tab-en_curso")).toBeVisible();
  await page.getByTestId("gestion-tab-completada").click();
  await expect(page.getByTestId("gestion-tab-completada")).toHaveClass(/is-active/);
  await page.getByTestId("gestion-tab-cerrada_rechazo").click();
  await expect(page.getByTestId("gestion-tab-cerrada_rechazo")).toHaveClass(/is-active/);
  await page.getByTestId("gestion-tab-en_curso").click();
  await expect(page.getByTestId("gestion-tab-en_curso")).toHaveClass(/is-active/);
});
