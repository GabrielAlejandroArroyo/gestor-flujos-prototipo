import { expect, test, type Page } from "@playwright/test";
import { openCatalog } from "./helpers";

async function dragReactFlowHandle(
  page: Page,
  sourceNode: ReturnType<Page["locator"]>,
  targetNode: ReturnType<Page["locator"]>,
): Promise<void> {
  const from = sourceNode.locator(".react-flow__handle.source").first();
  const to = targetNode.locator(".react-flow__handle.target").first();
  await expect(from).toBeVisible();
  await expect(to).toBeVisible();
  const fromBox = await from.boundingBox();
  const toBox = await to.boundingBox();
  if (!fromBox || !toBox) throw new Error("No se encontraron los puntos de conexión.");
  await page.mouse.move(fromBox.x + fromBox.width / 2, fromBox.y + fromBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(toBox.x + toBox.width / 2, toBox.y + toBox.height / 2, { steps: 24 });
  await page.mouse.up();
}

test("UC-DISENO-CONNECT — unir dos pasos y persistir al guardar", async ({ page }) => {
  await openCatalog(page);
  const stamp = Date.now();
  const startId = `n_start_${stamp}`;
  const manualId = `n_manual_${stamp}`;
  const res = await page.request.post("/api/flows", {
    data: {
      name: `Borrador conexión ${stamp}`,
      type: "General",
      nodes: [
        {
          id: startId,
          kind: "inicio",
          name: "Start",
          x: 80,
          y: 160,
          usedParamIds: [],
        },
        {
          id: manualId,
          kind: "manual",
          name: "User Task",
          x: 360,
          y: 160,
          usedParamIds: [],
        },
      ],
      transitions: [],
      screens: {
        [manualId]: {
          blocks: [{ id: `blk_${stamp}`, type: "comentario", text: "" }],
        },
      },
    },
  });
  expect(res.status(), await res.text()).toBe(201);
  const { flow } = (await res.json()) as { flow: { id: string } };

  await page.goto(`/diseno/${flow.id}`);
  await expect(page.locator(".react-flow")).toBeVisible({ timeout: 15_000 });
  await expect(page.locator(".react-flow__node")).toHaveCount(2);
  await expect(page.locator(".react-flow__edge")).toHaveCount(0);

  const nodes = page.locator(".react-flow__node");
  await dragReactFlowHandle(page, nodes.nth(0), nodes.nth(1));
  await expect(page.locator(".react-flow__edge")).toHaveCount(1, { timeout: 10_000 });

  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByRole("button", { name: "Guardar" })).toBeDisabled({ timeout: 15_000 });

  await page.reload();
  await expect(page.locator(".react-flow")).toBeVisible({ timeout: 15_000 });
  await expect(page.locator(".react-flow__edge")).toHaveCount(1);
});