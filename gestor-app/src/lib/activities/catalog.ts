/**
 * Catálogo de actividades reutilizables: se deriva de los nodos de flujos
 * listo/borrador del cliente (mismo criterio que el mock HTML).
 */

import { NODE_KINDS, type FlowNode, type NodeKind } from "@/lib/engine/flow-types";
import type { MockFlowDefinition } from "@/lib/db/flow-mapper";
import { createId } from "@/lib/ids";

/** Componentes visibles en el catálogo (sin Agente IA), como en el mock. */
export const ACTIVITY_CATALOG_KINDS = new Set<NodeKind>([
  NODE_KINDS.INICIO,
  NODE_KINDS.FIN,
  NODE_KINDS.GATEWAY,
  NODE_KINDS.MANUAL,
  NODE_KINDS.AUTOMATICA,
]);

/** Nodos que tiene sentido clonar en un borrador (no Start/End). */
export const REUSABLE_ACTIVITY_KINDS = new Set<NodeKind>([
  NODE_KINDS.MANUAL,
  NODE_KINDS.AUTOMATICA,
  NODE_KINDS.GATEWAY,
]);

export interface CatalogActivity {
  id: string;
  sourceFlowId: string;
  sourceFlowName: string;
  sourceFlowStatus: string;
  sourceNodeId: string;
  name: string;
  description: string;
  kind: NodeKind;
  kindLabel: string;
  reusable: boolean;
}

export function componentKindLabel(kind: string): string {
  if (kind === NODE_KINDS.INICIO) return "Start Event";
  if (kind === NODE_KINDS.FIN) return "End Event";
  if (kind === NODE_KINDS.GATEWAY) return "Gateway";
  if (kind === NODE_KINDS.MANUAL) return "User Task";
  if (kind === NODE_KINDS.AUTOMATICA) return "Service Task";
  if (kind === NODE_KINDS.AGENTE_IA) return "Agente IA";
  return kind;
}

function catalogFlows(flows: MockFlowDefinition[]): MockFlowDefinition[] {
  return flows
    .filter((f) => f.status === "listo" || f.status === "borrador")
    .sort((a, b) => {
      if (a.status === "listo" && b.status !== "listo") return -1;
      if (b.status === "listo" && a.status !== "listo") return 1;
      return String(a.name ?? "").localeCompare(String(b.name ?? ""), "es");
    });
}

/** Orden BFS por sequence desde el Start; el resto al final por nombre. */
function listFlowCatalogComponents(flow: MockFlowDefinition): FlowNode[] {
  const catalogNodes = (flow.nodes ?? []).filter((n) =>
    ACTIVITY_CATALOG_KINDS.has(n.kind as NodeKind),
  );
  const nodeById = Object.fromEntries((flow.nodes ?? []).map((n) => [n.id, n]));
  const start = flow.nodes?.find((n) => n.kind === NODE_KINDS.INICIO);
  const byFrom = new Map<string, string[]>();
  for (const t of flow.transitions ?? []) {
    if ((t.lineType ?? "sequence") !== "sequence") continue;
    const list = byFrom.get(t.fromId) ?? [];
    list.push(t.toId);
    byFrom.set(t.fromId, list);
  }

  const ordered: FlowNode[] = [];
  const seen = new Set<string>();
  if (start) {
    const queue = [start.id];
    while (queue.length > 0) {
      const id = queue.shift()!;
      if (seen.has(id)) continue;
      seen.add(id);
      const node = nodeById[id];
      if (node && ACTIVITY_CATALOG_KINDS.has(node.kind as NodeKind)) {
        ordered.push(node);
      }
      for (const next of byFrom.get(id) ?? []) {
        if (!seen.has(next)) queue.push(next);
      }
    }
  }

  const rest = catalogNodes
    .filter((n) => !seen.has(n.id))
    .sort((a, b) => String(a.name ?? "").localeCompare(String(b.name ?? ""), "es"));
  return [...ordered, ...rest];
}

export function buildActivityCatalog(
  flows: MockFlowDefinition[],
  q?: string,
): CatalogActivity[] {
  const query = (q ?? "").trim().toLowerCase();
  const entries: CatalogActivity[] = [];

  for (const flow of catalogFlows(flows)) {
    for (const node of listFlowCatalogComponents(flow)) {
      const kind = node.kind as NodeKind;
      const kindLabel = componentKindLabel(kind);
      const entry: CatalogActivity = {
        id: `${flow.id}:${node.id}`,
        sourceFlowId: flow.id,
        sourceFlowName: flow.name,
        sourceFlowStatus: flow.status,
        sourceNodeId: node.id,
        name: node.name || node.id,
        description: node.description?.trim() || "—",
        kind,
        kindLabel,
        reusable: REUSABLE_ACTIVITY_KINDS.has(kind),
      };
      if (query) {
        const haystack = [
          entry.name,
          entry.description,
          entry.kindLabel,
          entry.kind,
          entry.sourceFlowName,
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(query)) continue;
      }
      entries.push(entry);
    }
  }

  return entries;
}

export function cloneNodeForDraft(
  source: FlowNode,
  existingNodes: FlowNode[],
): FlowNode {
  const maxX = existingNodes.reduce((m, n) => Math.max(m, n.x ?? 0), 0);
  const maxY = existingNodes.reduce((m, n) => Math.max(m, n.y ?? 0), 180);
  const clone: FlowNode = {
    ...structuredClone(source),
    id: createId("node"),
    x: maxX + 180,
    y: maxY,
  };
  return clone;
}
