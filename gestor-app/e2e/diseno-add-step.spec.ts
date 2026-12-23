import { expect, test } from "@playwright/test";
import { openCatalog } from "./helpers";

test("UC-DISENO-ADD-STEP — agregar paso al lienzo y persistir al guardar", async ({ page }) => {
  await openCatalog(page);
  const stamp = Date.now();
  const res = await page.request.post("/api/flows", {
    data: {
      name: `Borrador paso ${stamp}`,
      type: "General",
      nodes: [
        {
          id: `n_start_${stamp}`,
          kind: "inicio",
          name: "Start",
          x: 80,
          y: 120,
          usedParamIds: [],
        },
      ],
      transitions: [],
    },
  });
  expect(res.status(), await res.text()).toBe(201);
  const { flow } = (await res.json()) as { flow: { id: string } };

  await page.goto(`/diseno/${flow.id}`);
  await expect(page.locator(".react-flow")).toBeVisible({ timeout: 15_000 });
  await expect(page.locator(".react-flow__node")).toHaveCount(1);

  await page.getByTestId("designer-add-manual").click();
  await expect(page.locator(".react-flow__node")).toHaveCount(2);
  await expect(page.locator(".react-flow__node").filter({ hasText: "User Task" })).toBeVisible();

  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByRole("button", { name: "Guardar" })).toBeDisabled({ timeout: 15_000 });

  await page.reload();
  await expect(page.locator(".react-flow")).toBeVisible({ timeout: 15_000 });
  await expect(page.locator(".react-flow__node")).toHaveCount(2);
  await expect(page.locator(".react-flow__node").filter({ hasText: "User Task" })).toBeVisible();
});