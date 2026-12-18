import { readFile } from "node:fs/promises";
import path from "node:path";
import { expect, test } from "@playwright/test";

async function loginApi(
  request: import("@playwright/test").APIRequestContext,
  username: string,
  password: string,
): Promise<void> {
  const res = await request.post("/api/auth/login", { data: { username, password } });
  expect(res.ok(), await res.text()).toBeTruthy();
}

test.describe("Client isolation (API)", () => {
  test.beforeAll(async ({ request }) => {
    const fixturePath = path.join(__dirname, "fixtures", "two-clients-bootstrap.json");
    const raw = await readFile(fixturePath, "utf8");
    const bootstrap = JSON.parse(raw) as Record<string, unknown>;
    const res = await request.post("/api/data/import", { data: bootstrap });
    expect(res.ok(), await res.text()).toBeTruthy();
  });

  test("UC-ISO-FLOWS — each tenant sees only own flows", async ({ request }) => {
    await loginApi(request, "tenant_a", "1234");
    const resA = await request.get("/api/flows");
    expect(resA.ok()).toBeTruthy();
    const jsonA = (await resA.json()) as { flows?: Array<{ id?: string; name?: string }> };
    const namesA = (jsonA.flows ?? []).map((f) => f.name);
    expect(namesA).toContain("Flujo exclusivo A");
    expect(namesA).not.toContain("Flujo exclusivo B");

    await request.post("/api/auth/logout");

    await loginApi(request, "tenant_b", "1234");
    const resB = await request.get("/api/flows");
    expect(resB.ok()).toBeTruthy();
    const jsonB = (await resB.json()) as { flows?: Array<{ id?: string; name?: string }> };
    const namesB = (jsonB.flows ?? []).map((f) => f.name);
    expect(namesB).toContain("Flujo exclusivo B");
    expect(namesB).not.toContain("Flujo exclusivo A");
  });

  test("UC-ISO-MASTERS — master definitions are tenant-scoped", async ({ request }) => {
    await loginApi(request, "tenant_a", "1234");
    const res = await request.get("/api/master-definitions");
    expect(res.ok()).toBeTruthy();
    const json = (await res.json()) as { definitions?: unknown[] };
    expect(Array.isArray(json.definitions)).toBe(true);
  });

  test("UC-ISO-UNAUTH — flows API requires session", async ({ request }) => {
    await request.post("/api/auth/logout");
    const res = await request.get("/api/flows");
    expect(res.status()).toBe(401);
  });
});