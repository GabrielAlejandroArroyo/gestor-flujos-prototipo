import { expect, test } from "@playwright/test";
import { loginAsLuna } from "./helpers";

test("UC-FLOW-PERSIST — Renombrar, guardar y ver en catálogo", async ({ page }) => {
  await loginAsLuna(page);
  await page.goto("/");
  await expect(page.getByTestId("catalog-table")).toBeVisible({ timeout: 45_000 });

  await page.getByTestId("catalog-new").click();
  await expect(page).toHaveURL(/\/diseno\/flow_/);
  await expect(page.getByTestId("designer-flow-name")).toHaveValue("Nuevo flujo");

  const uniqueName = `E2E flujo ${Date.now()}`;
  await page.getByTestId("designer-flow-name").fill(uniqueName);
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByRole("button", { name: "Guardar" })).toBeDisabled({ timeout: 15_000 });

  await page.getByRole("link", { name: "← Catálogo" }).click();
  await expect(page.getByTestId("catalog-table")).toBeVisible();
  await page.getByTestId("catalog-search").fill(uniqueName);
  await expect(page.getByTestId("catalog-table").getByText(uniqueName, { exact: true })).toBeVisible();
});