import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { ANON_REVOKED_TABLES } from "./supabase-anon-denied.spec";

const TENANT_TABLES = ANON_REVOKED_TABLES;

test.describe("RLS tenant read (issue #49)", () => {
  test("UC-RLS-READ-MIGRATION — tenant SELECT policies and no open read-all policies", async () => {
    const migrationsDir = path.join(process.cwd(), "supabase", "migrations");
    const files = (await readdir(migrationsDir)).filter((f) => f.endsWith(".sql")).sort();
    const rlsFiles = files.filter((f) => /rls_tenant_read/i.test(f));
    expect(rlsFiles.length, "expected rls_tenant_read migration").toBe(1);

    const sql = (await readFile(path.join(migrationsDir, rlsFiles[0]!), "utf8")).toLowerCase();

    expect(sql).toContain("gestor_jwt_client_id");
    expect(sql).toContain("auth.jwt()");

    for (const table of TENANT_TABLES) {
      expect(sql).toMatch(new RegExp(`on\\s+public\\.${table}[\\s\\S]*?for\\s+select`));
    }

    expect(sql).not.toMatch(/create policy[^;]*_all[^;]*for\s+all/i);
    expect(sql).not.toMatch(/create policy\s+"?flows_read_all"?/);
    expect(sql).not.toMatch(/create policy\s+"?instances_read_all"?/);
  });
});