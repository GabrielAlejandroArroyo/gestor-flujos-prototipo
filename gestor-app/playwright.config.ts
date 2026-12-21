import { defineConfig, devices } from "@playwright/test";

// Workers import src/lib directly, so they need the flag too, not only the dev server.
process.env.GESTOR_FORCE_MEMORY_DB = "1";

const PORT = Number(process.env.E2E_PORT ?? 3000);
const BASE_URL = process.env.E2E_BASE_URL ?? `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 20_000 },
  reporter: [
    ["list"],
    ["html", { open: "never", outputFolder: "playwright-report" }],
    ["./e2e/reporters/use-case-videos.ts"],
  ],
  use: {
    baseURL: BASE_URL,
    locale: "es-AR",
    timezoneId: "America/Argentina/Buenos_Aires",
    video: { mode: "on", size: { width: 1280, height: 720 } },
    screenshot: "on",
    trace: "retain-on-failure",
    viewport: { width: 1280, height: 720 },
  },
  webServer: {
    command: `npx next dev --port ${PORT}`,
    url: BASE_URL,
    // A reused `next dev` would lack GESTOR_ALLOW_DEMO_KEYS / SESSION_SECRET below.
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      ...(process.env as Record<string, string>),
      GESTOR_ALLOW_DEMO_KEYS: "1",
      // Blank Supabase vars are dropped on Windows and .env.local reloads them; a positive flag survives.
      GESTOR_FORCE_MEMORY_DB: "1",
      SESSION_SECRET: process.env.SESSION_SECRET || "e2e-test-session-secret-32-chars-minimum!!",
    },
  },
  projects: [
    { name: "setup", testMatch: /global\.setup\.ts/ },
    {
      name: "chromium",
      dependencies: ["setup"],
      use: {
        ...devices["Desktop Chrome"],
        ...(process.env.E2E_BROWSER_CHANNEL
          ? { channel: process.env.E2E_BROWSER_CHANNEL }
          : {}),
      },
      testIgnore: /global\.setup\.ts/,
    },
  ],
});
