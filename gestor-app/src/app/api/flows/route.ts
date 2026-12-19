import { isAuthError, requireClientAccess, requireSessionAppUser } from "@/lib/auth/client-scope";
import { listFlows, listReadyFlows, saveFlow } from "@/lib/db/repository";
import type { MockFlowDefinition } from "@/lib/db/flow-mapper";
import { createId } from "@/lib/ids";
import { NextResponse } from "next/server";

function starterGraph(): Pick<MockFlowDefinition, "nodes" | "transitions"> {
  const startId = createId("node");
  const taskId = createId("node");
  const endId = createId("node");
  return {
    nodes: [
      { id: startId, kind: "inicio", name: "Inicio", x: 120, y: 180, usedParamIds: [] },
      {
        id: taskId,
        kind: "automatica",
        name: "Tarea automática",
        x: 320,
        y: 180,
        usedParamIds: [],
        integration: { executionMode: "mock", mockResponse: { ok: true } },
      },
      { id: endId, kind: "fin", name: "Fin", x: 520, y: 180, usedParamIds: [] },
    ],
    transitions: [
      { id: createId("tr"), fromId: startId, toId: taskId, condition: "siempre", lineType: "sequence" },
      { id: createId("tr"), fromId: taskId, toId: endId, condition: "siempre", lineType: "sequence" },
    ],
  };
}

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const auth = await requireClientAccess(request);
    if (isAuthError(auth)) return auth;
    const { searchParams } = new URL(request.url);
    const readyOnly = searchParams.get("readyOnly") === "1" || searchParams.get("ready") === "1";
    if (readyOnly && !searchParams.get("status") && !searchParams.get("q")) {
      const flows = await listReadyFlows();
      return NextResponse.json({ flows });
    }
    const flows = await listFlows({
      status: searchParams.get("status") ?? undefined,
      q: searchParams.get("q") ?? undefined,
      flowTypeId: searchParams.get("flowTypeId") ?? undefined,
      readyOnly,
    });
    return NextResponse.json({ flows });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error al listar flujos";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const auth = await requireSessionAppUser();
    if (isAuthError(auth)) return auth;
    const body = (await request.json()) as Partial<MockFlowDefinition>;
    if (
      (body.nodes !== undefined && !Array.isArray(body.nodes)) ||
      (body.transitions !== undefined && !Array.isArray(body.transitions))
    ) {
      return NextResponse.json({ error: "Definición de flujo inválida." }, { status: 400 });
    }
    const id = createId("flow");
    const trimmedName =
      typeof body.name === "string" ? body.name.trim() : "";
    const name = trimmedName || "Nuevo flujo";
    const graph =
      body.nodes === undefined
        ? starterGraph()
        : { nodes: body.nodes, transitions: body.transitions ?? [] };
    const flow: MockFlowDefinition = {
      id,
      name,
      type: body.type ?? "General",
      description: body.description,
      status: "borrador",
      inputParams: body.inputParams ?? [],
      nodes: graph.nodes,
      transitions: graph.transitions,
      screens: body.screens ?? {},
      lineageId: id,
      version: null,
      supersedesFlowId: null,
      flowTypeId: body.flowTypeId ?? null,
    };
    const saved = await saveFlow(flow);
    return NextResponse.json({ flow: saved }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error al crear flujo";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
