import { NODE_KINDS, type FlowDefinition, type FlowTransition } from "@/lib/engine/flow-types";
import { createId } from "@/lib/ids";

export class DesignerConnectError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DesignerConnectError";
  }
}

function sequenceCondition(
  flow: FlowDefinition,
  fromId: string,
  explicit?: string | null,
): string {
  const from = flow.nodes.find((n) => n.id === fromId);
  if (!from) throw new DesignerConnectError("Nodo de origen inexistente.");
  if (from.kind === NODE_KINDS.FIN) {
    throw new DesignerConnectError("End Event no puede tener conexiones de salida.");
  }
  if (from.kind === NODE_KINDS.GATEWAY) {
    if (explicit === "aceptar" || explicit === "rechazar") return explicit;
    throw new DesignerConnectError("Desde el gateway usá los puertos aceptar o rechazar.");
  }
  return "siempre";
}

/** Adds a sequence-flow transition between two nodes (draft designer). */
export function addFlowTransition(
  flow: FlowDefinition,
  fromId: string,
  toId: string,
  opts?: { condition?: string | null; lineType?: string },
): FlowDefinition {
  if (fromId === toId) {
    throw new DesignerConnectError("No podés conectar un paso consigo mismo.");
  }
  const to = flow.nodes.find((n) => n.id === toId);
  if (!to) throw new DesignerConnectError("Nodo destino inexistente.");

  const lineType = opts?.lineType ?? "sequence";
  const condition =
    lineType === "sequence"
      ? sequenceCondition(flow, fromId, opts?.condition)
      : (opts?.condition ?? "siempre");

  const transitions = flow.transitions ?? [];
  const duplicate = transitions.some(
    (t) =>
      t.fromId === fromId &&
      t.toId === toId &&
      (t.lineType ?? "sequence") === lineType &&
      (lineType === "sequence" ? t.condition === condition : true),
  );
  if (duplicate) {
    throw new DesignerConnectError("Esa conexión ya existe.");
  }

  const transition: FlowTransition = {
    id: createId("tr"),
    fromId,
    toId,
    lineType,
    condition,
  };

  return { ...flow, transitions: [...transitions, transition] };
}