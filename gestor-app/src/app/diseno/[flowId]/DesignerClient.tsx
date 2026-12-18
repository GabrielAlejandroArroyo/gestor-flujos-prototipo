"use client";

import DesignerFlowCanvas from "@/components/flows/DesignerFlowCanvas";
import type { MockFlowDefinition } from "@/lib/db/flow-mapper";
import { flowStatusLabel } from "@/lib/flow-lifecycle";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

function definitionSignature(flow: MockFlowDefinition): string {
  const { nodes, transitions, inputParams, lanes, screens, description } = flow;
  return JSON.stringify({ nodes, transitions, inputParams, lanes, screens, description });
}

function isFlowDirty(current: MockFlowDefinition, saved: MockFlowDefinition): boolean {
  if (current.name !== saved.name) return true;
  return definitionSignature(current) !== definitionSignature(saved);
}

export default function DesignerClient({ flowId }: { flowId: string }): React.ReactElement {
  const [flow, setFlow] = useState<MockFlowDefinition | null>(null);
  const [savedSnapshot, setSavedSnapshot] = useState<MockFlowDefinition | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const dirty = useMemo(() => {
    if (!flow || !savedSnapshot) return false;
    return isFlowDirty(flow, savedSnapshot);
  }, [flow, savedSnapshot]);

  const load = useCallback(async (): Promise<void> => {
    const res = await fetch(`/api/flows/${flowId}`);
    const json = (await res.json()) as { flow?: MockFlowDefinition; error?: string };
    if (!res.ok) throw new Error(json.error ?? "No se pudo cargar");
    const loaded = json.flow ?? null;
    setFlow(loaded);
    setSavedSnapshot(loaded);
  }, [flowId]);

  useEffect(() => {
    load().catch((e: unknown) => setError(e instanceof Error ? e.message : "Error"));
  }, [load]);

  async function save(next?: MockFlowDefinition): Promise<void> {
    const payload = next ?? flow;
    if (!payload) return;
    const trimmedName = payload.name.trim();
    if (!trimmedName) {
      setError("El nombre del flujo no puede quedar vacío.");
      return;
    }
    const toSave: MockFlowDefinition = { ...payload, name: trimmedName };
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/flows/${flowId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(toSave),
      });
      const json = (await res.json()) as { flow?: MockFlowDefinition; error?: string };
      if (!res.ok) throw new Error(json.error ?? "No se pudo guardar");
      const saved = json.flow ?? toSave;
      setFlow(saved);
      setSavedSnapshot(saved);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Error");
    } finally {
      setSaving(false);
    }
  }

  if (!flow) {
    return (
      <section className="panel">
        <p className="gestion-empty">{error ?? "Cargando diseñador…"}</p>
      </section>
    );
  }

  const editable = flow.status === "borrador";

  return (
    <section className="panel designer-panel">
      <div className="catalog-header">
        <div>
          <Link href="/" className="designer-back">
            ← Catálogo
          </Link>
          <label className="designer-flow-name-label" htmlFor="designer-flow-name">
            Nombre del flujo
          </label>
          <input
            id="designer-flow-name"
            data-testid="designer-flow-name"
            className="designer-flow-name panel-title"
            type="text"
            value={flow.name}
            disabled={!editable}
            onChange={(e) => {
              const nextName = e.target.value;
              setFlow({ ...flow, name: nextName });
              if (nextName.trim()) {
                setError((prev) =>
                  prev === "El nombre del flujo no puede quedar vacío." ? null : prev,
                );
              }
            }}
          />
          <p className="designer-meta">
            {flowStatusLabel(flow.status)} · {flow.type}
          </p>
        </div>
        <div className="catalog-actions">
          <button
            type="button"
            className="btn btn-primary"
            disabled={!dirty || saving || !editable}
            onClick={() => save()}
          >
            {saving ? "Guardando…" : "Guardar"}
          </button>
        </div>
      </div>
      {error ? <p style={{ color: "var(--danger)" }}>{error}</p> : null}
      <DesignerFlowCanvas
        flow={flow}
        onFlowChange={(updated) => {
          setFlow(updated as MockFlowDefinition);
        }}
      />
    </section>
  );
}