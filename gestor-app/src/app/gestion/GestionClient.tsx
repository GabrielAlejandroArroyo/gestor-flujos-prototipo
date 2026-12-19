"use client";

import { getCurrentNode, statusLabel } from "@/lib/engine/core";
import type { FlowDefinition, FlowInstance, TraceEntry } from "@/lib/engine/flow-types";
import { NODE_KINDS } from "@/lib/engine/flow-types";
import { useCallback, useEffect, useMemo, useState } from "react";

type GestionTab = "en_curso" | "completada" | "cerrada_rechazo";

const TABS: { id: GestionTab; label: string }[] = [
  { id: "en_curso", label: "En curso" },
  { id: "completada", label: "Completadas" },
  { id: "cerrada_rechazo", label: "Cerradas por rechazo" },
];

function traceTypeLabel(type: string): string {
  const map: Record<string, string> = {
    inicio: "Inicio",
    manual: "User Task",
    automatica: "Automático",
    gateway: "Gateway",
    integration_request: "Integración",
    integration_response: "Respuesta",
    fin: "Fin",
    error: "Error",
    pendiente: "Pendiente",
    info: "Info",
  };
  return map[type] ?? type;
}

function traceDecisionLabel(decision: string): string {
  if (decision === "aceptar") return "Aceptar";
  if (decision === "rechazar") return "Rechazar";
  if (decision === "siempre") return "Siempre";
  return decision;
}

function InstanceTrace({ instance }: { instance: FlowInstance }): React.ReactElement {
  const entries = useMemo(
    () =>
      [...instance.trace].sort(
        (a, b) => new Date(a.at).getTime() - new Date(b.at).getTime(),
      ),
    [instance.trace],
  );

  if (entries.length === 0) {
    return <p className="gestion-empty">Sin eventos en la traza.</p>;
  }

  return (
    <ul className="trace-list" data-testid="instance-trace">
      {entries.map((entry: TraceEntry) => {
        const node = entry.nodeId
          ? instance.flowSnapshot.nodes.find((n) => n.id === entry.nodeId)
          : null;
        return (
          <li key={entry.id} className="trace-item" data-testid="trace-item">
            <div className="instance-preview-trace-head">
              <time dateTime={entry.at}>{entry.at}</time>
              <span className="badge badge-borrador">{traceTypeLabel(entry.type)}</span>
            </div>
            <p className="instance-preview-trace-msg">{entry.message}</p>
            {node ? <p className="form-hint">Paso: {node.name}</p> : null}
            {entry.decision ? (
              <p className="form-hint">
                <strong>Decisión:</strong> {traceDecisionLabel(entry.decision)}
              </p>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

export default function GestionClient(): React.ReactElement {
  const [flows, setFlows] = useState<FlowDefinition[]>([]);
  const [instancesByTab, setInstancesByTab] = useState<Record<GestionTab, FlowInstance[]>>({
    en_curso: [],
    completada: [],
    cerrada_rechazo: [],
  });
  const [tab, setTab] = useState<GestionTab>("en_curso");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [flowId, setFlowId] = useState<string>("");
  const [inputValues, setInputValues] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const instances = instancesByTab[tab];
  const selectedFlow = flows.find((f) => f.id === flowId) ?? flows[0] ?? null;
  const selectedInstance = useMemo(() => {
    if (!selectedId) return null;
    return (
      instancesByTab.en_curso.find((i) => i.id === selectedId) ??
      instancesByTab.completada.find((i) => i.id === selectedId) ??
      instancesByTab.cerrada_rechazo.find((i) => i.id === selectedId) ??
      null
    );
  }, [instancesByTab, selectedId]);
  const currentNode = selectedInstance ? getCurrentNode(selectedInstance) : null;
  const isFinished = selectedInstance ? selectedInstance.status !== "en_curso" : false;

  const counts = useMemo(
    () => ({
      en_curso: instancesByTab.en_curso.length,
      completada: instancesByTab.completada.length,
      cerrada_rechazo: instancesByTab.cerrada_rechazo.length,
    }),
    [instancesByTab],
  );

  const refresh = useCallback(async (): Promise<void> => {
    setError(null);
    const [flowsRes, enCursoRes, compRes, cerrRes] = await Promise.all([
      fetch("/api/flows?readyOnly=1"),
      fetch("/api/instances?status=en_curso"),
      fetch("/api/instances?status=completada"),
      fetch("/api/instances?status=cerrada_rechazo"),
    ]);
    const flowsJson = (await flowsRes.json()) as { flows?: FlowDefinition[]; error?: string };
    const enJson = (await enCursoRes.json()) as { instances?: FlowInstance[] };
    const compJson = (await compRes.json()) as { instances?: FlowInstance[] };
    const cerrJson = (await cerrRes.json()) as { instances?: FlowInstance[] };

    if (!flowsRes.ok) throw new Error(flowsJson.error ?? "Error cargando flujos");
    if (!enCursoRes.ok || !compRes.ok || !cerrRes.ok) {
      throw new Error("Error cargando instancias");
    }

    setFlows(flowsJson.flows ?? []);
    setInstancesByTab({
      en_curso: enJson.instances ?? [],
      completada: compJson.instances ?? [],
      cerrada_rechazo: cerrJson.instances ?? [],
    });
    if (!flowId && flowsJson.flows?.[0]) setFlowId(flowsJson.flows[0].id);
  }, [flowId]);

  useEffect(() => {
    refresh()
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Error"))
      .finally(() => setLoading(false));
  }, [refresh]);

  async function handleStart(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!selectedFlow) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/engine/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ flowId: selectedFlow.id, inputValues }),
      });
      const json = (await res.json()) as { instance?: FlowInstance; error?: string };
      if (!res.ok) throw new Error(json.error ?? "No se pudo iniciar");
      if (json.instance) {
        setSelectedId(json.instance.id);
        setTab(json.instance.status === "en_curso" ? "en_curso" : json.instance.status);
      }
      await refresh();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Error");
    } finally {
      setBusy(false);
    }
  }

  async function handleResolve(payload: Record<string, unknown>): Promise<void> {
    if (!selectedInstance) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/engine/resolve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ instanceId: selectedInstance.id, ...payload }),
      });
      const json = (await res.json()) as { instance?: FlowInstance; error?: string };
      if (!res.ok) throw new Error(json.error ?? "No se pudo resolver");
      if (json.instance) {
        setSelectedId(json.instance.id);
        if (json.instance.status !== "en_curso") {
          setTab(json.instance.status);
        }
      }
      await refresh();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Error");
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="panel">
        <p className="gestion-empty">Cargando motor de ejecución…</p>
      </div>
    );
  }

  return (
    <div className="gestion-layout">
      <section className="panel">
        <h2 className="panel-title">Instanciar flujo</h2>
        {error ? <p style={{ color: "var(--danger)" }}>{error}</p> : null}
        {flows.length === 0 ? (
          <p className="gestion-empty">No hay flujos listos.</p>
        ) : (
          <form className="form-grid" onSubmit={handleStart}>
            <div className="form-row">
              <label>Flujo</label>
              <select
                value={flowId || selectedFlow?.id || ""}
                onChange={(e) => setFlowId(e.target.value)}
                data-testid="gestion-flow-select"
                required
              >
                {flows.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>
            {selectedFlow?.inputParams.map((p) => (
              <div className="form-row" key={p.id}>
                <label>{p.label}</label>
                <input
                  name={p.key}
                  required={p.required}
                  value={inputValues[p.key] ?? ""}
                  onChange={(e) =>
                    setInputValues((prev) => ({ ...prev, [p.key]: e.target.value }))
                  }
                />
              </div>
            ))}
            <button type="submit" className="btn btn-primary" data-testid="gestion-start" disabled={busy}>
              Iniciar instancia
            </button>
          </form>
        )}

        <div className="gestion-hub-tabs" role="tablist" aria-label="Estado de instancias">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              className={`gestion-tab ${tab === t.id ? "is-active" : ""}`}
              data-testid={`gestion-tab-${t.id}`}
              onClick={() => setTab(t.id)}
            >
              {t.label} ({counts[t.id]})
            </button>
          ))}
        </div>

        <div className="card-grid">
          {instances.map((inst) => {
            const node = tab === "en_curso" ? getCurrentNode(inst) : null;
            return (
              <article
                key={inst.id}
                className={`panel instance-card ${selectedId === inst.id ? "is-selected" : ""}`}
                data-testid="instance-card"
                data-instance-id={inst.id}
                data-instance-status={inst.status}
                onClick={() => setSelectedId(inst.id)}
                onKeyDown={(e) => e.key === "Enter" && setSelectedId(inst.id)}
                role="button"
                tabIndex={0}
              >
                <strong>{inst.flowName}</strong>
                <div className="instance-card__meta">{inst.startedAt}</div>
                {tab === "en_curso" ? (
                  <div className="instance-card__step" data-testid="instance-pending-step">
                    Pendiente: {node?.name ?? "—"}
                  </div>
                ) : (
                  <div className="instance-card__step">
                    <span
                      className={`badge badge-${inst.status === "completada" ? "completada" : "rechazada"}`}
                    >
                      {statusLabel(inst.status)}
                    </span>
                  </div>
                )}
              </article>
            );
          })}
          {instances.length === 0 ? (
            <p className="gestion-empty">Sin instancias en esta pestaña.</p>
          ) : null}
        </div>
      </section>

      <section className="panel resolver-panel">
        <h2 className="panel-title">{isFinished ? "Instancia terminada" : "Resolver actividad"}</h2>
        {!selectedInstance ? (
          <p className="gestion-empty">Seleccioná una instancia para resolver o ver la traza.</p>
        ) : (
          <>
            {isFinished ? (
              <p data-testid="instance-finished-status">
                Instancia finalizada:{" "}
                <span
                  className={`badge badge-${selectedInstance.status === "completada" ? "completada" : "rechazada"}`}
                >
                  {statusLabel(selectedInstance.status)}
                </span>
              </p>
            ) : !currentNode ? (
              <p className="gestion-empty">No hay nodo pendiente en esta instancia.</p>
            ) : currentNode.kind === NODE_KINDS.AUTOMATICA ? (
              <>
                <p data-testid="current-activity">
                  <strong>{currentNode.name}</strong> (Service Task)
                </p>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={busy}
                  onClick={() => handleResolve({ kind: "automatica" })}
                >
                  Ejecutar y continuar
                </button>
              </>
            ) : currentNode.kind === NODE_KINDS.AGENTE_IA ? (
              <>
                <p data-testid="current-activity">
                  <strong>{currentNode.name}</strong> (Agente IA · HITL)
                </p>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={busy}
                  onClick={() =>
                    handleResolve({
                      kind: "agente_ia",
                      resolutionData: { status: "approved" },
                    })
                  }
                >
                  Simular respuesta recibida
                </button>
              </>
            ) : currentNode.kind === NODE_KINDS.GATEWAY ? (
              <>
                <p data-testid="current-activity">
                  <strong>{currentNode.name}</strong> (Exclusive Gateway)
                </p>
                <div className="preview-actions">
                  <button
                    type="button"
                    className="btn btn-success"
                    disabled={busy}
                    onClick={() => handleResolve({ kind: "gateway", decision: "aceptar" })}
                  >
                    Aceptar
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger"
                    disabled={busy}
                    onClick={() => handleResolve({ kind: "gateway", decision: "rechazar" })}
                  >
                    Rechazar
                  </button>
                </div>
              </>
            ) : currentNode.kind === NODE_KINDS.MANUAL ? (
              <>
                <p data-testid="current-activity">
                  <strong>{currentNode.name}</strong>
                </p>
                <p style={{ fontSize: "0.85rem", color: "var(--muted)" }}>
                  {currentNode.description ?? "User Task"}
                </p>
                <div className="preview-actions">
                  <button
                    type="button"
                    className="btn btn-success"
                    data-testid="resolve-accept"
                    disabled={busy}
                    onClick={() =>
                      handleResolve({
                        kind: "manual",
                        decision: "aceptar",
                        comment: "Aprobado desde gestión",
                      })
                    }
                  >
                    Aceptar
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger"
                    data-testid="resolve-reject"
                    disabled={busy}
                    onClick={() =>
                      handleResolve({
                        kind: "manual",
                        decision: "rechazar",
                        comment: "Rechazado desde gestión",
                      })
                    }
                  >
                    Rechazar
                  </button>
                </div>
              </>
            ) : (
              <p>Nodo no resoluble: {currentNode.name}</p>
            )}

            <div className="gestion-trace-block" data-testid="instance-trace-panel">
              <h3 className="panel-subtitle">Traza</h3>
              <p className="gestion-preview-legend">
                Historial de acciones con fecha, decisiones y pasos del flujo.
              </p>
              <InstanceTrace instance={selectedInstance} />
            </div>
          </>
        )}
      </section>
    </div>
  );
}
