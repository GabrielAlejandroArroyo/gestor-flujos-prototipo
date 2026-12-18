import { expect, test } from "@playwright/test";
import { openCatalog } from "./helpers";

test("UC-DISENO-CANVAS — Abrir el canvas React Flow", async ({ page }) => {
  await openCatalog(page);
  await expect(page.getByTestId("catalog-table")).toBeVisible();
  await page.getByRole("link", { name: "Abrir" }).first().click();
  await expect(page).toHaveURL(/\/diseno\//);
  await expect(page.locator(".designer-canvas")).toBeVisible();
  await expect(page.locator(".react-flow")).toBeVisible({ timeout: 15_000 });
});

test("UC-DISENO-VERSIONAR — Versionar un flujo listo", async ({ page }) => {
  await openCatalog(page);
  await page.getByTestId("catalog-status").selectOption("listo");
  const versionar = page.getByRole("button", { name: "Versionar" }).first();
  await expect(versionar).toBeVisible();
  await versionar.click();

  const designer = page.waitForURL(/\/diseno\/flow_/, { timeout: 10_000 });
  const error = page.getByText(/Ya hay un borrador|Solo podés versionar/i);
  await Promise.race([
    designer.then(() => "ok"),
    error.waitFor({ state: "visible" }).then(() => "error"),
  ]);

  if (page.url().includes("/diseno/")) {
    await expect(page.getByText(/Borrador/)).toBeVisible();
  } else {
    await expect(error).toBeVisible();
  }
});

test("UC-DISENO-CONFIRMAR — Validar al confirmar un borrador incompleto", async ({ page }) => {
  await openCatalog(page);
  const res = await page.request.post("/api/flows", {
    data: { name: `Borrador incompleto ${Date.now()}`, type: "General", nodes: [] },
  });
  expect(res.status(), await res.text()).toBe(201);
  const { flow } = (await res.json()) as { flow: { id: string } };

  await page.goto(`/diseno/${flow.id}`);
  await page.getByTestId("designer-activate").click();
  await expect(page.getByText(/Start Event/).first()).toBeVisible();
  await expect(page.getByTestId("designer-activate")).toBeVisible();
  await expect(page.locator(".designer-meta")).toContainText("Borrador");
});
