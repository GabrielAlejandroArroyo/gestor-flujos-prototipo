import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { createSupabaseServerClient, isSupabaseConfigured } from "../src/lib/supabase/server";
import { withEnv } from "./with-env";

/** Must match tables revoked in the newest *_revoke_anon*.sql migration. */
export const ANON_REVOKED_TABLES = [
  "clients",
  "flows",
  "instances",
  "flow_types",
  "entities",
  "master_definitions",
  "master_records",
  "master_audit",
  "app_users",
  "client_api_keys",
] as const;

const FAKE_URL = "https://example.supabase.co";
const FAKE_ANON = "fake-anon-key";
const FAKE_SERVICE = "fake-service-role-key";

test.describe("Supabase anon access closed (issue #32)", () => {
  test("UC-ANON-MIGRATION — revoke migration covers all data tables and schema usage", async () => {
    const migrationsDir = path.join(process.cwd(), "supabase", "migrations");
    const files = await readdir(migrationsDir);
    const revokeFiles = files.filter((f) => /_revoke_anon.*\.sql$/i.test(f)).sort();
    expect(revokeFiles.length, "expected at least one *_revoke_anon*.sql migration").toBeGreaterThan(0);

    const latest = revokeFiles[revokeFiles.length - 1]!;
    const sql = (await readFile(path.join(migrationsDir, latest), "utf8")).toLowerCase();

    for (const table of ANON_REVOKED_TABLES) {
      expect(sql).toMatch(
        new RegExp(`revoke\\s+all\\s+on\\s+table\\s+public\\.${table}\\s+from\\s+anon`),
      );
    }
    expect(sql).toMatch(/revoke\s+usage\s+on\s+schema\s+public\s+from\s+anon/);

    const ordered = files.filter((f) => f.endsWith(".sql")).sort();
    const revokeIdx = ordered.indexOf(latest);
    expect(revokeIdx, "revoke migration must be the latest sql file or followed only by safe files").toBeGreaterThanOrEqual(0);
    const afterRevoke = ordered.slice(revokeIdx + 1);
    for (const file of afterRevoke) {
      const body = (await readFile(path.join(migrationsDir, file), "utf8")).toLowerCase();
      expect(body, `migration ${file} must not grant privileges to anon`).not.toMatch(
        /grant[\s\S]*?\bto\s+anon\b/,
      );
    }
  });

  test("UC-SERVICE-ROLE-MIGRATION — grant migration gives service_role DML on all data tables", async () => {
    const migrationsDir = path.join(process.cwd(), "supabase", "migrations");
    const files = await readdir(migrationsDir);
    const grantFiles = files.filter((f) => /_grant_service_role.*\.sql$/i.test(f)).sort();
    expect(grantFiles.length, "expected grant_service_role migration").toBeGreaterThan(0);

    const latest = grantFiles[grantFiles.length - 1]!;
    const sql = (await readFile(path.join(migrationsDir, latest), "utf8")).toLowerCase();

    expect(sql).toMatch(/grant\s+usage\s+on\s+schema\s+public\s+to\s+service_role/);
    for (const table of ANON_REVOKED_TABLES) {
      expect(sql).toContain(`public.${table}`);
    }
    expect(sql).toMatch(/grant\s+select,\s*insert,\s*update,\s*delete[\s\S]*\bto\s+service_role\b/);
  });

  test("UC-ANON-SERVER — production config requires service role, not anon alone", async () => {
    await withEnv(
      {
        NODE_ENV: "production",
        GESTOR_FORCE_MEMORY_DB: undefined,
        NEXT_PUBLIC_SUPABASE_URL: FAKE_URL,
        NEXT_PUBLIC_SUPABASE_ANON_KEY: FAKE_ANON,
        SUPABASE_SERVICE_ROLE_KEY: undefined,
      },
      () => {
        expect(isSupabaseConfigured()).toBe(false);
        expect(createSupabaseServerClient()).toBeNull();
      },
    );

    await withEnv(
      {
        NODE_ENV: "production",
        GESTOR_FORCE_MEMORY_DB: undefined,
        NEXT_PUBLIC_SUPABASE_URL: FAKE_URL,
        NEXT_PUBLIC_SUPABASE_ANON_KEY: FAKE_ANON,
        SUPABASE_SERVICE_ROLE_KEY: FAKE_SERVICE,
      },
      () => {
        expect(isSupabaseConfigured()).toBe(true);
        expect(createSupabaseServerClient()).not.toBeNull();
      },
    );
  });
});

const liveSupabase = process.env.SWF_E2E_LIVE_SUPABASE === "1";

test.describe("Supabase authenticated access closed (issue #46)", () => {
  test("UC-AUTH-MIGRATION — revoke migration covers all data tables and schema usage", async () => {
    const migrationsDir = path.join(process.cwd(), "supabase", "migrations");
    const files = await readdir(migrationsDir);
    const revokeFiles = files.filter((f) => /_revoke_authenticated.*\.sql$/i.test(f)).sort();
    expect(revokeFiles.length, "expected *_revoke_authenticated*.sql migration").toBeGreaterThan(0);

    const latest = revokeFiles[revokeFiles.length - 1]!;
    const sql = (await readFile(path.join(migrationsDir, latest), "utf8")).toLowerCase();

    for (const table of ANON_REVOKED_TABLES) {
      expect(sql).toMatch(
        new RegExp(`revoke\\s+all\\s+on\\s+table\\s+public\\.${table}\\s+from\\s+authenticated`),
      );
    }
    expect(sql).toMatch(/revoke\s+usage\s+on\s+schema\s+public\s+from\s+authenticated/);
  });
});

test.describe("UC-ANON-LIVE — PostgREST denies anon (optional)", () => {
  test.skip(!liveSupabase, "Set SWF_E2E_LIVE_SUPABASE=1 with URL and publishable key in env");

  test("GET /rest/v1/flows is not allowed with publishable key", async () => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    expect(url, "NEXT_PUBLIC_SUPABASE_URL").toBeTruthy();
    expect(anonKey, "NEXT_PUBLIC_SUPABASE_ANON_KEY").toBeTruthy();

    const res = await fetch(`${url}/rest/v1/flows?select=id`, {
      headers: {
        apikey: anonKey!,
        Authorization: `Bearer ${anonKey}`,
      },
    });
    expect(res.ok, `expected anon denied, got ${res.status}`).toBe(false);
  });
});