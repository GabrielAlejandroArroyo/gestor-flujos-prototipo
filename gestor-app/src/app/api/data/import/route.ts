import { readFile } from "node:fs/promises";
import path from "node:path";
import { findForeignOwnership, importAppState, importClientAppState } from "@/lib/db/import-state";
import { stampClient } from "@/lib/db/client-state";
import { assignDemoTenants, ensureKnownClients } from "@/lib/mock/demo-tenants";
import { parseBootstrapToAppState, type BootstrapFile } from "@/lib/mock/bootstrap";
import { getSessionAppUser } from "@/lib/auth/session";
import { isTestBootstrapEnabled } from "@/lib/auth/test-bootstrap";
import type { MockAppState } from "@/lib/db/memory-full-state";
import { NextResponse } from "next/server";

async function loadTestingBootstrap(): Promise<BootstrapFile> {
  const filePath = path.join(
    process.cwd(),
    "..",
    "prototipo",
    "data",
    "environments",
    "testing-bootstrap.json",
  );
  const raw = await readFile(filePath, "utf8");
  return JSON.parse(raw) as BootstrapFile;
}

async function loadE2eTwoClientsFixture(): Promise<BootstrapFile> {
  const filePath = path.join(process.cwd(), "e2e", "fixtures", "two-clients-bootstrap.json");
  const raw = await readFile(filePath, "utf8");
  return JSON.parse(raw) as BootstrapFile;
}

function unauthorized(): NextResponse {
  return NextResponse.json({ error: "No autorizado." }, { status: 401 });
}

async function loadTestSeed(useTestingBootstrap: boolean): Promise<MockAppState> {
  if (useTestingBootstrap) {
    return assignDemoTenants(parseBootstrapToAppState(await loadTestingBootstrap()));
  }
  const state = parseBootstrapToAppState(await loadE2eTwoClientsFixture());
  ensureKnownClients(state);
  return state;
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const contentType = request.headers.get("content-type") ?? "";
    if (!contentType.includes("application/json")) return unauthorized();

    const body = (await request.json()) as
      | BootstrapFile
      | { useTestingBootstrap?: boolean; useE2eTwoClientsFixture?: boolean };

    const useTestingBootstrap = "useTestingBootstrap" in body && body.useTestingBootstrap === true;
    const useE2eTwoClientsFixture =
      "useE2eTwoClientsFixture" in body && body.useE2eTwoClientsFixture === true;

    if (useTestingBootstrap || useE2eTwoClientsFixture) {
      if (!isTestBootstrapEnabled()) return unauthorized();
      const state = await loadTestSeed(useTestingBootstrap);
      await importAppState(state);
      return NextResponse.json({ ok: true, counts: countState(state) });
    }

    const sessionUser = await getSessionAppUser();
    if (!sessionUser) return unauthorized();

    if (!("entries" in body)) {
      return NextResponse.json({ error: "Cuerpo de import inválido." }, { status: 400 });
    }

    const clientId = sessionUser.client_id;
    const incoming = stampClient(parseBootstrapToAppState(body), clientId);
    const conflicts = await findForeignOwnership(incoming, clientId);
    if (conflicts.length > 0) {
      return NextResponse.json(
        { error: "El respaldo incluye registros de otro cliente." },
        { status: 409 },
      );
    }
    const result = await importClientAppState(incoming, clientId);
    return NextResponse.json({
      ok: true,
      counts: countState(result.imported),
      dropped: result.dropped,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error al importar";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

function countState(state: ReturnType<typeof parseBootstrapToAppState>) {
  return {
    flows: state.flows.length,
    instances: state.instances.length,
    flowTypes: state.flowTypes.length,
    entities: state.entities.length,
    masterDefinitions: state.masterDefinitions.length,
    masterRecords: state.masterRecords.length,
    masterAudit: state.masterAudit.length,
    appUsers: state.appUsers.length,
    apiKeys: (state.apiKeys ?? []).length,
  };
}