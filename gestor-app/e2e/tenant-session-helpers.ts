import { expect, type APIRequestContext } from "@playwright/test";

export async function seedTwoClientFixture(request: APIRequestContext): Promise<void> {
  const res = await request.post("/api/data/import", { data: { useE2eTwoClientsFixture: true } });
  expect(res.ok(), await res.text()).toBeTruthy();
}

export async function restoreTestingBootstrap(request: APIRequestContext): Promise<void> {
  const res = await request.post("/api/data/import", { data: { useTestingBootstrap: true } });
  expect(res.ok(), await res.text()).toBeTruthy();
}

export async function loginApi(
  request: APIRequestContext,
  username: string,
  password = "1234",
): Promise<void> {
  const res = await request.post("/api/auth/login", { data: { username, password } });
  expect(res.ok(), await res.text()).toBeTruthy();
}

export async function logoutApi(request: APIRequestContext): Promise<void> {
  const res = await request.post("/api/auth/logout");
  expect(res.ok(), await res.text()).toBeTruthy();
}

export function parseExportPayload(exportBody: {
  entries?: { gestor_flujos_prototipo_v3?: string };
}): { flows: Array<{ id?: string; name?: string; clientId?: string }> } {
  const raw = exportBody.entries?.gestor_flujos_prototipo_v3;
  expect(raw, "export must include gestor_flujos_prototipo_v3").toBeTruthy();
  return JSON.parse(raw!) as { flows: Array<{ id?: string; name?: string; clientId?: string }> };
}