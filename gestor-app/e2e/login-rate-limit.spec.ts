import { expect, test } from "@playwright/test";
import { POST as loginPost } from "../src/app/api/auth/login/route";
import {
  isLoginRateLimitEnabled,
  resetLoginRateLimitsForTests,
} from "../src/lib/auth/login-rate-limit";
import { isPasswordHash, verifyPassword } from "../src/lib/auth/password";
import { withEnv } from "./with-env";

const E2E_SESSION_SECRET = "e2e-test-session-secret-32-chars-minimum!!";

function loginRequest(username: string, password: string): Request {
  return new Request("http://localhost/api/auth/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
}

test.describe("Login rate limit (#46)", () => {
  test.beforeEach(() => {
    resetLoginRateLimitsForTests();
  });

  test.afterEach(() => {
    resetLoginRateLimitsForTests();
  });

  test("UC-SEC-RATELIMIT — blocks after repeated failed logins", async () => {
    await withEnv(
      {
        GESTOR_FORCE_MEMORY_DB: "1",
        GESTOR_LOGIN_RATE_LIMIT: "1",
        SESSION_SECRET: E2E_SESSION_SECRET,
      },
      async () => {
        expect(isLoginRateLimitEnabled()).toBe(true);
        const username = "luna";
        for (let i = 0; i < 8; i += 1) {
          const res = await loginPost(loginRequest(username, `wrong-${i}`));
          expect(res.status).toBe(401);
        }
        const blocked = await loginPost(loginRequest(username, "1234"));
        expect(blocked.status).toBe(429);
        const body = (await blocked.json()) as { error?: string };
        expect(body.error).toMatch(/Demasiados intentos/);
      },
    );
  });
});

test.describe("Password hashing (#46)", () => {
  test("scrypt verify round-trip", async () => {
    const { hashPassword } = await import("../src/lib/auth/password");
    const hash = await hashPassword("1234");
    expect(isPasswordHash(hash)).toBe(true);
    expect(await verifyPassword("1234", hash)).toBe(true);
    expect(await verifyPassword("wrong", hash)).toBe(false);
    expect(await verifyPassword("1234", "1234")).toBe(true);
  });
});