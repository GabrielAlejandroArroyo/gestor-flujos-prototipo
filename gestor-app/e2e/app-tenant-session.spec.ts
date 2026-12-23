import { expect, test } from "@playwright/test";
import {
  loginApi,
  logoutApi,
  parseExportPayload,
  restoreTestingBootstrap,
  seedTwoClientFixture,
} from "./tenant-session-helpers";

const FLOW_A = "Flujo exclusivo A";
const FLOW_B = "Flujo exclusivo B";
const CLIENT_A = "client_demo_a";
const CLIENT_B = "client_demo_b";

test.describe("App tenant session (issue #51)", () => {
  test.beforeAll(async ({ request }) => {
    await seedTwoClientFixture(request);
  });

  test.afterAll(async ({ request }) => {
    await restoreTestingBootstrap(request);
  });

  test("UC-APP-51-SESSION — login A sees A; logout and login B sees B", async ({ request }) => {
    await loginApi(request, "tenant_a");
    const resA = await request.get("/api/flows");
    expect(resA.ok()).toBeTruthy();
    const namesA = ((await resA.json()) as { flows?: Array<{ name?: string }> }).flows?.map(
      (f) => f.name,
    );
    expect(namesA).toContain(FLOW_A);
    expect(namesA).not.toContain(FLOW_B);

    const sessionA = await request.get("/api/auth/session");
    const userA = (await sessionA.json()) as { user?: { username?: string } };
    expect(userA.user?.username).toBe("tenant_a");

    await logoutApi(request);

    await loginApi(request, "tenant_b");
    const resB = await request.get("/api/flows");
    expect(resB.ok()).toBeTruthy();
    const namesB = ((await resB.json()) as { flows?: Array<{ name?: string }> }).flows?.map(
      (f) => f.name,
    );
    expect(namesB).toContain(FLOW_B);
    expect(namesB).not.toContain(FLOW_A);

    const sessionB = await request.get("/api/auth/session");
    const userB = (await sessionB.json()) as { user?: { username?: string } };
    expect(userB.user?.username).toBe("tenant_b");
  });

  test("UC-APP-51-EXPORT — backup for tenant A excludes tenant B rows", async ({ request }) => {
    await loginApi(request, "tenant_a");
    const res = await request.get("/api/data/export");
    expect(res.ok(), await res.text()).toBeTruthy();
    const payload = parseExportPayload(await res.json());
    const flowNames = payload.flows.map((f) => f.name);
    const flowIds = payload.flows.map((f) => f.id);
    const clientIds = payload.flows.map((f) => f.clientId);

    expect(flowNames).toContain(FLOW_A);
    expect(flowNames).not.toContain(FLOW_B);
    expect(flowIds).not.toContain("flow_exclusive_b");
    expect(clientIds.every((id) => id === CLIENT_A || !id)).toBe(true);
    expect(clientIds).not.toContain(CLIENT_B);
  });

  test("UC-APP-51-UI — catalog shows own flows after switching users in the browser", async ({
    page,
    request,
  }) => {
    await page.goto("/login");
    await page.getByTestId("login-username").fill("tenant_a");
    await page.getByTestId("login-password").fill("1234");
    await page.getByTestId("login-submit").click();
    await expect(page).toHaveURL(/\/gestion/);

    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Catálogo de flujos" })).toBeVisible();
    const table = page.getByTestId("catalog-table");
    await expect(table).toBeVisible({ timeout: 45_000 });
    await expect(table).toContainText(FLOW_A);
    await expect(table).not.toContainText(FLOW_B);

    await logoutApi(request);
    await page.context().clearCookies();

    await page.goto("/login");
    await page.getByTestId("login-username").fill("tenant_b");
    await page.getByTestId("login-password").fill("1234");
    await page.getByTestId("login-submit").click();
    await expect(page).toHaveURL(/\/gestion/);

    await page.goto("/");
    await expect(table).toBeVisible({ timeout: 45_000 });
    await expect(table).toContainText(FLOW_B);
    await expect(table).not.toContainText(FLOW_A);
  });
});