import { expect, test } from "@playwright/test";
import { loginAsLuna } from "./helpers";

async function openMaestros(page: import("@playwright/test").Page): Promise<void> {
  await loginAsLuna(page);
  await page.goto("/maestros");
  await expect(page.getByRole("heading", { name: "Maestros y entidades" })).toBeVisible();
  await expect(page.getByTestId("flow-type-name")).toBeVisible({ timeout: 45_000 });
}

test("UC-MAESTROS-LISTA — Consultar tipos, entidades y maestros", async ({ page }) => {
  await openMaestros(page);
  await expect(page.getByRole("heading", { name: "Tipos de flujo" })).toBeVisible();
  await expect(page.getByRole("heading", { name: /Entidades/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: /Definiciones de maestros/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: /Registros/ })).toBeVisible();
});

test("UC-MAESTROS-TIPO — Agregar un tipo de flujo", async ({ page }) => {
  await openMaestros(page);
  const name = `Tipo E2E ${Date.now()}`;
  await page.getByTestId("flow-type-name").fill(name);
  await page.getByTestId("flow-type-add").click();
  await expect(page.getByTestId("flow-type-list").getByText(name, { exact: true })).toBeVisible();
});

test("UC-MAESTROS-ELEGIR-TIPO — Crear tipo y elegirlo al crear un flujo", async ({ page }) => {
  await openMaestros(page);
  const typeName = `Tipo crear ${Date.now()}`;
  await page.getByTestId("flow-type-name").fill(typeName);
  await page.getByTestId("flow-type-add").click();
  await expect(page.getByTestId("flow-type-list").getByText(typeName, { exact: true })).toBeVisible();

  await page.goto("/");
  await expect(page.getByTestId("catalog-table")).toBeVisible({ timeout: 45_000 });
  await expect(page.getByTestId("catalog-new-type")).toBeVisible();

  const option = page.getByTestId("catalog-new-type").locator("option", { hasText: typeName });
  const value = await option.getAttribute("value");
  expect(value).toBeTruthy();
  await page.getByTestId("catalog-new-type").selectOption(value!);
  await page.getByTestId("catalog-new").click();
  await expect(page).toHaveURL(/\/diseno\/flow_/);
  await expect(page.getByTestId("designer-flow-name")).toHaveValue("Nuevo flujo");

  await page.getByRole("link", { name: "← Catálogo" }).click();
  await expect(page.getByTestId("catalog-table")).toBeVisible();
  await page.getByTestId("catalog-search").fill("Nuevo flujo");
  await expect(page.getByTestId("catalog-table").getByText(typeName).first()).toBeVisible();
});

test("UC-MAESTROS-PERSIST — Entidad y registro siguen al volver", async ({ page }) => {
  await openMaestros(page);
  const stamp = Date.now();
  const entityName = `Entidad E2E ${stamp}`;
  const definitionName = `Definición E2E ${stamp}`;
  const recordName = `Registro E2E ${stamp}`;

  await page.getByTestId("entity-name").fill(entityName);
  await page.getByTestId("entity-add").click();
  await expect(page.getByTestId("entity-list").getByText(entityName, { exact: true })).toBeVisible();

  await page.getByTestId("definition-name").fill(definitionName);
  const entityOption = page.getByTestId("definition-entity").locator("option", { hasText: entityName });
  const entityId = await entityOption.getAttribute("value");
  expect(entityId).toBeTruthy();
  await page.getByTestId("definition-entity").selectOption(entityId!);
  await page.getByTestId("definition-add").click();
  await expect(
    page.getByTestId("definition-list").getByText(definitionName, { exact: true }),
  ).toBeVisible();

  const definitionOption = page
    .getByTestId("record-definition")
    .locator("option", { hasText: definitionName });
  const definitionId = await definitionOption.getAttribute("value");
  expect(definitionId).toBeTruthy();
  await page.getByTestId("record-definition").selectOption(definitionId!);
  await page.getByTestId("record-name").fill(recordName);
  await page.getByTestId("record-add").click();
  await expect(page.getByTestId("record-list").getByText(recordName, { exact: true })).toBeVisible();

  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.getByTestId("entity-list").getByText(entityName, { exact: true })).toBeVisible({
    timeout: 45_000,
  });
  await expect(
    page.getByTestId("definition-list").getByText(definitionName, { exact: true }),
  ).toBeVisible();
  await expect(page.getByTestId("record-list").getByText(recordName, { exact: true })).toBeVisible();
});
