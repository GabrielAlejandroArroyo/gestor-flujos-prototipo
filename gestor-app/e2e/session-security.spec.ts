import { createHmac, randomBytes } from "node:crypto";
import { expect, test } from "@playwright/test";
import {
  areDemoApiKeysEnabled,
  DEMO_API_KEY_A,
  DEMO_API_KEY_B,
  DEMO_API_KEY_ROWS,
} from "../src/lib/auth/demo-api-keys";
import {
  isSessionSecretReady,
  openSessionCookieValue,
  sealSessionCookieValue,
} from "../src/lib/auth/session-cookie";
import { POST as loginPost } from "../src/app/api/auth/login/route";
import { findActiveApiKeyByToken } from "../src/lib/db/repository";
import { getMemoryState } from "../src/lib/db/memory-full-state";
import { parseBootstrapToAppState } from "../src/lib/mock/bootstrap";

const COOKIE_NAME = "gestor_mock_session";
const OLD_HARDCODED_KEY = "gestor-prototype-session-signing-v1";

type Env = Record<string, string | undefined>;

const ENV_KEYS = [
  "NODE_ENV",
  "SESSION_SECRET",
  "GESTOR_ALLOW_DEMO_KEYS",
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
] as const;

/** Runs `fn` with a patched process.env and always restores it; Supabase vars are blanked. */
async function withEnv<T>(patch: Env, fn: () => T | Promise<T>): Promise<T> {
  const env = process.env as Env;
  const saved = Object.fromEntries(ENV_KEYS.map((k) => [k, env[k]]));
  const blankSupabase: Env = {
    NEXT_PUBLIC_SUPABASE_URL: undefined,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: undefined,
    SUPABASE_SERVICE_ROLE_KEY: undefined,
  };
  for (const [k, v] of Object.entries({ ...blankSupabase, ...patch })) {
    if (v === undefined) delete env[k];
    else env[k] = v;
  }
  try {
    return await fn();
  } finally {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete env[k];
      else env[k] = v;
    }
  }
}

function signWith(secret: string | Buffer, payload: object): string {
  const payloadB64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = createHmac("sha256", secret).update(payloadB64, "utf8").digest("base64url");
  return `${payloadB64}.${sig}`;
}

async function login(
  request: import("@playwright/test").APIRequestContext,
  username: string,
): Promise<{ id: string; username: string; displayName: string; clientId: string }> {
  const res = await request.post("/api/auth/login", { data: { username, password: "1234" } });
  expect(res.status(), await res.text()).toBe(200);
  return ((await res.json()) as { user: { id: string; username: string; displayName: string; clientId: string } }).user;
}

async function expectRejected(
  request: import("@playwright/test").APIRequestContext,
  cookieValue: string,
): Promise<void> {
  const headers = { cookie: `${COOKIE_NAME}=${cookieValue}` };
  const flows = await request.get("/api/flows", { headers });
  expect(flows.status()).toBe(401);
  const session = await request.get("/api/auth/session", { headers });
  expect(await session.json()).toEqual({ user: null });
}

test.describe("Session security and demo keys (#30)", () => {
  test.beforeAll(async ({ request }) => {
    const res = await request.post("/api/data/import", { data: { useE2eTwoClientsFixture: true } });
    expect(res.ok(), await res.text()).toBeTruthy();
  });

  test.afterAll(async ({ request }) => {
    const res = await request.post("/api/data/import", { data: { useTestingBootstrap: true } });
    expect(res.ok(), await res.text()).toBeTruthy();
  });

  test("UC-SEC-LOGIN — valid login works and only shows own client data", async ({ request }) => {
    const user = await login(request, "tenant_a");
    expect(user.username).toBe("tenant_a");
    const res = await request.get("/api/flows");
    expect(res.status()).toBe(200);
    const names = ((await res.json()) as { flows: Array<{ name?: string }> }).flows.map((f) => f.name);
    expect(names).toContain("Flujo exclusivo A");
    expect(names).not.toContain("Flujo exclusivo B");
  });

  test("UC-SEC-FORGED — cookies forged outside the app are rejected", async ({ playwright }) => {
    const real = await playwright.request.newContext({ baseURL: test.info().project.use.baseURL });
    const user = await login(real, "tenant_a");
    const state = await real.storageState();
    const genuine = state.cookies.find((c) => c.name === COOKIE_NAME)?.value ?? "";
    expect(genuine).toContain(".");
    await real.dispose();

    const anon = await playwright.request.newContext({ baseURL: test.info().project.use.baseURL });
    await expectRejected(anon, signWith(OLD_HARDCODED_KEY, user));
    await expectRejected(anon, signWith(randomBytes(32), user));

    const [, genuineSig] = genuine.split(".");
    const tampered = Buffer.from(
      JSON.stringify({ ...user, id: "user_demo_b", clientId: "client_demo_b" }),
      "utf8",
    ).toString("base64url");
    await expectRejected(anon, `${tampered}.${genuineSig}`);
    await anon.dispose();
  });

  test("UC-SEC-PROD-SECRET — production fails closed without a strong SESSION_SECRET", async () => {
    const strong = "x".repeat(32);
    const sealed = await withEnv({ NODE_ENV: "production", SESSION_SECRET: strong }, () =>
      sealSessionCookieValue('{"id":"u1"}'),
    );
    await withEnv({ NODE_ENV: "production", SESSION_SECRET: strong }, () =>
      expect(openSessionCookieValue(sealed)).toBe('{"id":"u1"}'),
    );

    for (const secret of [undefined, "too-short-secret"]) {
      await withEnv({ NODE_ENV: "production", SESSION_SECRET: secret }, () => {
        expect(isSessionSecretReady()).toBe(false);
        expect(() => sealSessionCookieValue('{"id":"u1"}')).toThrow(/SESSION_SECRET/);
        expect(openSessionCookieValue(sealed)).toBeNull();
        expect(openSessionCookieValue(signWith(OLD_HARDCODED_KEY, { id: "u1" }))).toBeNull();
      });
    }

    await withEnv({ NODE_ENV: "development", SESSION_SECRET: "too-short-secret" }, () => {
      expect(isSessionSecretReady()).toBe(false);
      expect(() => sealSessionCookieValue('{"id":"u1"}')).toThrow(/SESSION_SECRET/);
    });
    await withEnv({ NODE_ENV: "development", SESSION_SECRET: undefined }, () =>
      expect(isSessionSecretReady()).toBe(true),
    );

    const loginWith = (password: string): Request =>
      new Request("http://localhost/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ username: "tenant_a", password }),
      });
    await withEnv({ NODE_ENV: "production", SESSION_SECRET: "too-short-secret" }, async () => {
      const good = await loginPost(loginWith("1234"));
      const bad = await loginPost(loginWith("wrong-password"));
      expect(good.status).toBe(503);
      expect(bad.status).toBe(good.status);
      const goodBody = await good.text();
      expect(await bad.text()).toBe(goodBody);
      expect(JSON.parse(goodBody)).toEqual({
        error: "Configuración de sesión incompleta en el servidor.",
      });
      expect(goodBody).not.toMatch(/SESSION_SECRET|must|characters/);
    });
  });

  test("UC-SEC-DEMO-KEYS — fixed demo keys are off outside test mode", async () => {
    await withEnv({ NODE_ENV: "development", GESTOR_ALLOW_DEMO_KEYS: undefined }, () =>
      expect(areDemoApiKeysEnabled()).toBe(false),
    );
    await withEnv({ NODE_ENV: "production", GESTOR_ALLOW_DEMO_KEYS: undefined }, () =>
      expect(areDemoApiKeysEnabled()).toBe(false),
    );
    await withEnv({ NODE_ENV: "production", GESTOR_ALLOW_DEMO_KEYS: "1" }, () =>
      expect(areDemoApiKeysEnabled()).toBe(false),
    );
    await withEnv({ NODE_ENV: "development", GESTOR_ALLOW_DEMO_KEYS: "1" }, () =>
      expect(areDemoApiKeysEnabled()).toBe(true),
    );

    const ts = new Date().toISOString();
    const state = getMemoryState();
    const privateToken = `gf_private_${randomBytes(8).toString("hex")}`;
    state.apiKeys = [
      ...DEMO_API_KEY_ROWS.map((k) => ({ ...k, created_at: ts, updated_at: ts })),
      { id: "key_private", client_id: "client_demo_a", name: "Privada", token: privateToken, active: true, created_at: ts, updated_at: ts },
    ];

    const reusedDemoIdToken = `gf_reused_${randomBytes(8).toString("hex")}`;
    state.apiKeys.push({
      id: "key_demo_a",
      client_id: "client_demo_a",
      name: "Demo con otro token",
      token: reusedDemoIdToken,
      active: true,
      created_at: ts,
      updated_at: ts,
    });

    await withEnv({ NODE_ENV: "development", GESTOR_ALLOW_DEMO_KEYS: undefined }, async () => {
      expect(await findActiveApiKeyByToken(DEMO_API_KEY_A)).toBeNull();
      expect(await findActiveApiKeyByToken(DEMO_API_KEY_B)).toBeNull();
      expect(await findActiveApiKeyByToken(reusedDemoIdToken)).toBeNull();
      expect((await findActiveApiKeyByToken(privateToken))?.id).toBe("key_private");
    });
    await withEnv({ NODE_ENV: "production", GESTOR_ALLOW_DEMO_KEYS: "1" }, async () => {
      expect(await findActiveApiKeyByToken(DEMO_API_KEY_A)).toBeNull();
      expect(await findActiveApiKeyByToken(DEMO_API_KEY_B)).toBeNull();
    });

    const bootstrap = {
      entries: {
        gestor_flujos_prototipo_v3: JSON.stringify({
          flows: [],
          instances: [],
          flowTypes: [],
          entities: [],
          masterDefinitions: [],
          masterRecords: [],
          masterAuditLog: [],
          apiKeys: [
            ...DEMO_API_KEY_ROWS.map((k) => ({ id: k.id, clientId: k.client_id, name: k.name, token: k.token })),
            { id: "key_demo_b", clientId: "client_demo_b", name: "Demo B reusada", token: reusedDemoIdToken },
            { id: "key_private", clientId: "client_demo_a", name: "Privada", token: privateToken },
          ],
        }),
      },
    };
    await withEnv({ NODE_ENV: "development", GESTOR_ALLOW_DEMO_KEYS: undefined }, () =>
      expect((parseBootstrapToAppState(bootstrap).apiKeys ?? []).map((k) => k.id)).toEqual(["key_private"]),
    );
    await withEnv({ NODE_ENV: "development", GESTOR_ALLOW_DEMO_KEYS: "1" }, () =>
      expect((parseBootstrapToAppState(bootstrap).apiKeys ?? []).map((k) => k.id)).toEqual([
        "key_demo_a",
        "key_demo_b",
        "key_demo_b",
        "key_private",
      ]),
    );
  });
});
