import { isAuthError, requireSessionAppUser } from "@/lib/auth/client-scope";
import { cloneNodeForDraft, REUSABLE_ACTIVITY_KINDS } from "@/lib/activities/catalog";
import type { MockFlowDefinition } from "@/lib/db/flow-mapper";
import { getFlowById, saveFlow } from "@/lib/db/repository";
import type { FlowNode, NodeKind } from "@/lib/engine/flow-types";
import { isFlowEditable } from "@/lib/flow-lifecycle";
import { NextResponse } from "next/server";

interface ReuseBody {
  sourceFlowId?: string;
  sourceNodeId?: string;
  targetFlowId?: string;
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const auth = await requireSessionAppUser();
    if (isAuthError(auth)) return auth;

    const body = (await request.json()) as ReuseBody;
    const sourceFlowId = String(body.sourceFlowId ?? "").trim();
    const sourceNodeId = String(body.sourceNodeId ?? "").trim();
    const targetFlowId = String(body.targetFlowId ?? "").trim();
    if (!sourceFlowId || !sourceNodeId || !targetFlowId) {
      return NextResponse.json(
        { error: "Faltan sourceFlowId, sourceNodeId o targetFlowId." },
        { status: 400 },
      );
    }

    const sourceFlow = (await getFlowById(sourceFlowId)) as MockFlowDefinition | null;
    if (!sourceFlow) {
      return NextResponse.json({ error: "Flujo origen no encontrado." }, { status: 404 });
    }
    if (sourceFlow.status !== "listo" && sourceFlow.status !== "borrador") {
      return NextResponse.json(
        { error: "Solo se pueden reutilizar actividades de flujos listos o borrador." },
        { status: 400 },
      );
    }

    const sourceNode = (sourceFlow.nodes ?? []).find((n) => n.id === sourceNodeId) as
      | FlowNode
      | undefined;
    if (!sourceNode) {
      return NextResponse.json({ error: "Actividad origen no encontrada." }, { status: 404 });
    }
    if (!REUSABLE_ACTIVITY_KINDS.has(sourceNode.kind as NodeKind)) {
      return NextResponse.json(
        { error: "Ese tipo de componente no se puede reutilizar en un borrador." },
        { status: 400 },
      );
    }

    const targetFlow = (await getFlowById(targetFlowId)) as MockFlowDefinition | null;
    if (!targetFlow) {
      return NextResponse.json({ error: "Flujo destino no encontrado." }, { status: 404 });
    }
    if (!isFlowEditable(targetFlow)) {
      return NextResponse.json(
        { error: "Solo se pueden agregar actividades a un flujo en borrador." },
        { status: 400 },
      );
    }

    const cloned = cloneNodeForDraft(sourceNode, targetFlow.nodes ?? []);
    const merged: MockFlowDefinition = {
      ...targetFlow,
      nodes: [...(targetFlow.nodes ?? []), cloned],
    };
    const saved = await saveFlow(merged);
    return NextResponse.json({ flow: saved, node: cloned });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error al reutilizar actividad";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
