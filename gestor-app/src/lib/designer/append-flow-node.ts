import { NODE_KINDS, type FlowDefinition, type FlowNode, type NodeKind } from "@/lib/engine/flow-types";
import { createId } from "@/lib/ids";

const BASE_NAMES: Record<NodeKind, string> = {
  [NODE_KINDS.INICIO]: "Start",
  [NODE_KINDS.MANUAL]: "User Task",
  [NODE_KINDS.AUTOMATICA]: "Service Task",
  [NODE_KINDS.AGENTE_IA]: "Agente IA",
  [NODE_KINDS.GATEWAY]: "Decisión XOR",
  [NODE_KINDS.FIN]: "End",
};

export function defaultDesignerNodeName(kind: NodeKind, nodes: FlowNode[]): string {
  const base = BASE_NAMES[kind];
  const sameKind = nodes.filter((n) => n.kind === kind).length;
  return sameKind > 0 ? `${base} ${sameKind + 1}` : base;
}

export function nextDesignerNodePosition(nodes: FlowNode[]): { x: number; y: number } {
  if (nodes.length === 0) return { x: 120, y: 160 };
  let maxX = -Infinity;
  let sumY = 0;
  for (const n of nodes) {
    maxX = Math.max(maxX, n.x ?? 0);
    sumY += n.y ?? 160;
  }
  return { x: maxX + 200, y: Math.round(sumY / nodes.length) };
}

export class DesignerNodeAddError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DesignerNodeAddError";
  }
}

/** Appends a BPMN node to an editable draft (positions new nodes to the right of existing ones). */
export function appendFlowNode(flow: FlowDefinition, kind: NodeKind): FlowDefinition {
  const nodes = flow.nodes ?? [];
  if (kind === NODE_KINDS.INICIO && nodes.some((n) => n.kind === NODE_KINDS.INICIO)) {
    throw new DesignerNodeAddError("Solo puede haber un Start Event.");
  }

  const { x, y } = nextDesignerNodePosition(nodes);
  const node: FlowNode = {
    id: createId("node"),
    kind,
    name: defaultDesignerNodeName(kind, nodes),
    usedParamIds: [],
    x,
    y,
  };

  if (kind === NODE_KINDS.GATEWAY) {
    node.gatewayType = "exclusive";
  }
  if (kind === NODE_KINDS.AUTOMATICA && !node.integration) {
    node.integration = { executionMode: "mock", mockResponse: { ok: true } };
  }

  const screens =
    kind === NODE_KINDS.MANUAL
      ? {
          ...(flow.screens ?? {}),
          [node.id]: { blocks: [{ id: createId("blk"), type: "comentario", text: "" }] },
        }
      : flow.screens;

  return {
    ...flow,
    nodes: [...nodes, node],
    screens,
  };
}