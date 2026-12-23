"use client";

import { appendFlowNode, DesignerNodeAddError } from "@/lib/designer/append-flow-node";
import { NODE_KINDS, type FlowDefinition, type NodeKind } from "@/lib/engine/flow-types";

const ADDABLE_KINDS: Array<{ kind: NodeKind; label: string; testId: string }> = [
  { kind: NODE_KINDS.MANUAL, label: "User Task", testId: "designer-add-manual" },
  { kind: NODE_KINDS.AUTOMATICA, label: "Service Task", testId: "designer-add-automatica" },
  { kind: NODE_KINDS.FIN, label: "End Event", testId: "designer-add-fin" },
];

interface DesignerNodePaletteProps {
  flow: FlowDefinition;
  disabled?: boolean;
  onFlowChange: (flow: FlowDefinition) => void;
  onError?: (message: string) => void;
}

export default function DesignerNodePalette({
  flow,
  disabled = false,
  onFlowChange,
  onError,
}: DesignerNodePaletteProps): React.ReactElement {
  return (
    <div className="designer-palette" aria-label="Agregar pasos">
      <span className="designer-palette-label">Agregar paso</span>
      {ADDABLE_KINDS.map(({ kind, label, testId }) => (
        <button
          key={kind}
          type="button"
          className="btn btn-secondary designer-palette-btn"
          data-testid={testId}
          disabled={disabled}
          onClick={() => {
            try {
              onFlowChange(appendFlowNode(flow, kind));
            } catch (e: unknown) {
              const message =
                e instanceof DesignerNodeAddError
                  ? e.message
                  : e instanceof Error
                    ? e.message
                    : "No se pudo agregar el paso.";
              onError?.(message);
            }
          }}
        >
          {label}
        </button>
      ))}
    </div>
  );
}