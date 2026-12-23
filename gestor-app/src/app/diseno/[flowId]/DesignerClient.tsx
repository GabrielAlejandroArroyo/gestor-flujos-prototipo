"use client";

import DesignerFlowCanvas from "@/components/flows/DesignerFlowCanvas";
import DesignerNodePalette from "@/components/flows/DesignerNodePalette";
import type { MockFlowDefinition } from "@/lib/db/flow-mapper";
import { flowStatusLabel } from "@/lib/flow-lifecycle";
import Link from "next/link";
import { useRouter } from "next/navigation";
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
  const [lifecycleBusy, setLifecycleBusy] = useState(false);
  const [existingDraftId, setExistingDraftId] = useState<string | null>(null);
  const router = useRouter();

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

  async function save(next?: MockFlowDefinition): Promise<boolean> {
    const payload = next ?? flow;
    if (!payload) return false;
    const trimmedName = payload.name.trim();
    if (!trimmedName) {
      setError("El nombre del flujo no puede quedar vacío.");
      return false;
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
      return true;
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Error");
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function confirmFlow(): Promise<void> {
    if (dirty && !(await save())) return;
    setLifecycleBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/flows/${flowId}/activate`, { method: "POST" });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error ?? "No se pudo confirmar");
      await load();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Error");
    } finally {
      setLifecycleBusy(false);
    }
  }

  async function createVersion(): Promise<void> {
    setLifecycleBusy(true);
    setError(null);
    setExistingDraftId(null);
    try {
      const res = await fetch(`/api/flows/${flowId}/version`, { method: "POST" });
      const json = (await res.json()) as {
        flow?: MockFlowDefinition;
        error?: string;
        existingDraftId?: string;
      };
      if (json.existingDraftId) setExistingDraftId(json.existingDraftId);
      if (!res.ok || !json.flow?.id) throw new Error(json.error ?? "No se pudo crear la versión");
      router.push(`/diseno/${json.flow.id}`);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Error");
      setLifecycleBusy(false);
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
  const busy = saving || lifecycleBusy;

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
            disabled={!editable || busy}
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
            disabled={!dirty || !editable || busy}
            onClick={() => save()}
          >
            {saving ? "Guardando…" : "Guardar"}
          </button>
          {flow.status === "borrador" ? (
            <button
              type="button"
              className="btn btn-primary"
              data-testid="designer-activate"
              disabled={saving || lifecycleBusy}
              onClick={() => confirmFlow()}
            >
              {lifecycleBusy ? "Confirmando…" : "Confirmar"}
            </button>
          ) : null}
          {flow.status === "listo" ? (
            <button
              type="button"
              className="btn btn-primary"
              data-testid="designer-version"
              disabled={lifecycleBusy}
              onClick={() => createVersion()}
            >
              {lifecycleBusy ? "Creando versión…" : "Nueva versión"}
            </button>
          ) : null}
        </div>
      </div>
      {error ? (
        <p style={{ color: "var(--danger)" }}>
          {error}
          {existingDraftId ? (
            <>
              {" "}
              <Link href={`/diseno/${existingDraftId}`} data-testid="designer-existing-draft">
                Abrir borrador en curso
              </Link>
            </>
          ) : null}
        </p>
      ) : null}
      {editable ? (
        <DesignerNodePalette
          flow={flow}
          disabled={busy}
          onError={(message) => setError(message)}
          onFlowChange={(updated) => setFlow(updated as MockFlowDefinition)}
        />
      ) : null}
      <DesignerFlowCanvas
        flow={flow}
        busy={busy}
        onDesignerError={(message) => setError(message)}
        onFlowChange={(updated) => {
          setFlow(updated as MockFlowDefinition);
        }}
      />
    </section>
  );
}