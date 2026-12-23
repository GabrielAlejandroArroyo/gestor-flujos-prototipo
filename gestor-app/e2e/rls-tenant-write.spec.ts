import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { SUPABASE_DATA_TABLES as TENANT_TABLES } from "./supabase-data-tables";

test.describe("RLS tenant write (issue #50)", () => {
  test("UC-RLS-WRITE-MIGRATION — tenant write policies replace open with check (true)", async () => {
    const migrationsDir = path.join(process.cwd(), "supabase", "migrations");
    const files = (await readdir(migrationsDir)).filter((f) => f.endsWith(".sql")).sort();
    const writeMigration = files.filter((f) => /rls_tenant_write/i.test(f));
    expect(writeMigration.length, "expected rls_tenant_write migration").toBe(1);

    const sql = (await readFile(path.join(migrationsDir, writeMigration[0]!), "utf8")).toLowerCase();

    expect(sql).toContain("gestor_jwt_client_id");
    expect(sql).not.toMatch(/for\s+insert\s+with\s+check\s*\(\s*true\s*\)/);
    expect(sql).not.toMatch(/for\s+delete\s+using\s*\(\s*true\s*\)/);

    for (const table of TENANT_TABLES) {
      expect(sql).toMatch(new RegExp(`on\\s+public\\.${table}[\\s\\S]*?for\\s+insert`));
      expect(sql).toMatch(new RegExp(`on\\s+public\\.${table}[\\s\\S]*?for\\s+update`));
      expect(sql).toMatch(new RegExp(`on\\s+public\\.${table}[\\s\\S]*?for\\s+delete`));
    }
  });
});