import { readFile } from "node:fs/promises";
import path from "node:path";
import { importAppState } from "@/lib/db/import-state";
import { getMemoryState } from "@/lib/db/memory-full-state";
import { mergeClientAppState } from "@/lib/db/client-state";
import { assignDemoTenants, ensureKnownClients, ensureDefaultClientOnState } from "@/lib/mock/demo-tenants";
import { parseBootstrapToAppState, type BootstrapFile } from "@/lib/mock/bootstrap";
import { getSessionAppUser } from "@/lib/auth/session";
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

function isProduction(): boolean {
  return process.env.NODE_ENV === "production";
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const sessionUser = await getSessionAppUser();
    const contentType = request.headers.get("content-type") ?? "";

    if (!contentType.includes("application/json")) {
      if (sessionUser) {
        return NextResponse.json({ error: "No autorizado." }, { status: 401 });
      }
      return NextResponse.json({ error: "No autorizado." }, { status: 401 });
    }

    const body = (await request.json()) as
      | BootstrapFile
      | { useTestingBootstrap?: boolean; useE2eTwoClientsFixture?: boolean };

    const useTestingBootstrap = "useTestingBootstrap" in body && body.useTestingBootstrap === true;
    const useE2eTwoClientsFixture =
      "useE2eTwoClientsFixture" in body && body.useE2eTwoClientsFixture === true;

    if (!sessionUser) {
      if (useTestingBootstrap) {
        const bootstrap = await loadTestingBootstrap();
        let state = parseBootstrapToAppState(bootstrap);
        state = assignDemoTenants(state);
        await importAppState(state);
        return NextResponse.json({
          ok: true,
          counts: countState(state),
        });
      }
      if (useE2eTwoClientsFixture) {
        if (isProduction()) {
          return NextResponse.json({ error: "No autorizado." }, { status: 401 });
        }
        const bootstrap = await loadE2eTwoClientsFixture();
        let state = parseBootstrapToAppState(bootstrap);
        ensureKnownClients(state);
        await importAppState(state);
        return NextResponse.json({
          ok: true,
          counts: countState(state),
        });
      }
      return NextResponse.json({ error: "No autorizado." }, { status: 401 });
    }

    if (useTestingBootstrap || useE2eTwoClientsFixture) {
      return NextResponse.json({ error: "No autorizado." }, { status: 401 });
    }

    if (!("entries" in body)) {
      return NextResponse.json({ error: "Cuerpo de import inválido." }, { status: 400 });
    }

    let incoming = parseBootstrapToAppState(body);
    incoming = ensureDefaultClientOnState(incoming);
    const merged = mergeClientAppState(getMemoryState(), incoming, sessionUser.client_id);
    await importAppState(merged);
    return NextResponse.json({
      ok: true,
      counts: countState(merged),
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