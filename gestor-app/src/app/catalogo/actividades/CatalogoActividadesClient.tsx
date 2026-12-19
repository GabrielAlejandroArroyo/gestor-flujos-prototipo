"use client";

import type { CatalogActivity } from "@/lib/activities/catalog";
import type { MockFlowDefinition } from "@/lib/db/flow-mapper";
import { flowStatusLabel } from "@/lib/flow-lifecycle";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

export default function CatalogoActividadesClient(): React.ReactElement {
  const [activities, setActivities] = useState<CatalogActivity[]>([]);
  const [drafts, setDrafts] = useState<MockFlowDefinition[]>([]);
  const [q, setQ] = useState("");
  const [targetFlowId, setTargetFlowId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [lastInsertedNodeId, setLastInsertedNodeId] = useState<string | null>(null);
  const [lastTargetFlowId, setLastTargetFlowId] = useState<string | null>(null);

  const refresh = useCallback(async (): Promise<void> => {
    setError(null);
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20_000);
    try {
      const [actRes, draftsRes] = await Promise.all([
        fetch(`/api/activities?${params.toString()}`, { signal: controller.signal }),
        fetch("/api/flows?status=borrador", { signal: controller.signal }),
      ]);
      const actJson = (await actRes.json()) as {
        activities?: CatalogActivity[];
        error?: string;
      };
      const draftsJson = (await draftsRes.json()) as {
        flows?: MockFlowDefinition[];
        error?: string;
      };
      if (!actRes.ok) throw new Error(actJson.error ?? "Error cargando actividades");
      if (!draftsRes.ok) throw new Error(draftsJson.error ?? "Error cargando borradores");
      const nextDrafts = draftsJson.flows ?? [];
      setActivities(actJson.activities ?? []);
      setDrafts(nextDrafts);
      setTargetFlowId((prev) => {
        if (prev && nextDrafts.some((f) => f.id === prev)) return prev;
        return nextDrafts[0]?.id ?? "";
      });
    } finally {
      clearTimeout(timer);
    }
  }, [q]);

  useEffect(() => {
    refresh()
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Error"))
      .finally(() => setLoading(false));
  }, [refresh]);

  const draftLabelById = useMemo(() => {
    const map = new Map<string, string>();
    for (const d of drafts) map.set(d.id, d.name);
    return map;
  }, [drafts]);

  async function handleReuse(activity: CatalogActivity): Promise<void> {
    if (!targetFlowId) {
      setError("Elegí un flujo borrador destino antes de reutilizar.");
      return;
    }
    setBusyId(activity.id);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/activities/reuse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceFlowId: activity.sourceFlowId,
          sourceNodeId: activity.sourceNodeId,
          targetFlowId,
        }),
      });
      const json = (await res.json()) as {
        flow?: MockFlowDefinition;
        node?: { id?: string; name?: string };
        error?: string;
      };
      if (!res.ok) throw new Error(json.error ?? "No se pudo reutilizar");
      const draftName = draftLabelById.get(targetFlowId) ?? "borrador";
      const nodeName = json.node?.name ?? activity.name;
      setLastInsertedNodeId(json.node?.id ?? null);
      setLastTargetFlowId(json.flow?.id ?? targetFlowId);
      setMessage(`Se agregó «${nodeName}» al borrador «${draftName}».`);
      await refresh();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Error");
    } finally {
      setBusyId(null);
    }
  }

  if (loading) {
    return (
      <section className="panel panel--catalog" data-testid="activities-loading">
        <h2 className="panel-title">Catálogo de actividades</h2>
        <p className="gestion-empty">Cargando actividades…</p>
      </section>
    );
  }

  return (
    <section className="panel panel--catalog">
      <div className="catalog-header">
        <div>
          <h2 className="panel-title">Catálogo de actividades</h2>
          <p className="designer-meta">
            Podés buscar y reutilizar actividades ya definidas del cliente en un flujo borrador.
          </p>
        </div>
        <div className="catalog-new-actions">
          <div className="form-row catalog-new-type">
            <label htmlFor="activities-target-draft">Borrador destino</label>
            <select
              id="activities-target-draft"
              data-testid="activities-target-draft"
              value={targetFlowId}
              onChange={(e) => setTargetFlowId(e.target.value)}
              disabled={drafts.length === 0 || Boolean(busyId)}
            >
              {drafts.length === 0 ? (
                <option value="">Sin borradores — creá uno en el catálogo de flujos</option>
              ) : null}
              {drafts.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {error ? (
        <p style={{ color: "var(--danger)" }} data-testid="activities-error">
          {error}
        </p>
      ) : null}
      {message ? (
        <p data-testid="activities-message">
          {message}{" "}
          {lastTargetFlowId ? (
            <Link
              href={`/diseno/${lastTargetFlowId}`}
              data-testid="activities-open-draft"
              data-node-id={lastInsertedNodeId ?? undefined}
            >
              Abrir borrador
            </Link>
          ) : null}
        </p>
      ) : null}

      <div className="catalog-filters form-grid">
        <div className="form-row">
          <label htmlFor="activities-search">Buscar</label>
          <input
            id="activities-search"
            data-testid="activities-search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Nombre, tipo o flujo"
          />
        </div>
      </div>

      <div className="catalog-table-wrap">
        <table className="data-table" data-testid="activities-table">
          <thead>
            <tr>
              <th>Actividad</th>
              <th>Tipo</th>
              <th>Flujo</th>
              <th>Estado</th>
              <th>Acciones</th>
            </tr>
          </thead>
          <tbody>
            {activities.map((activity) => (
              <tr key={activity.id} data-testid="activities-row" data-activity-id={activity.id}>
                <td>
                  <div>{activity.name}</div>
                  {activity.description !== "—" ? (
                    <div className="designer-meta">{activity.description}</div>
                  ) : null}
                </td>
                <td>
                  <span className="badge badge-listo">{activity.kindLabel}</span>
                </td>
                <td>
                  <Link href={`/diseno/${activity.sourceFlowId}`}>{activity.sourceFlowName}</Link>
                </td>
                <td>
                  <span className={`badge badge-${activity.sourceFlowStatus}`}>
                    {flowStatusLabel(activity.sourceFlowStatus)}
                  </span>
                </td>
                <td className="catalog-actions">
                  <Link
                    className="btn btn-ghost btn-sm"
                    href={`/diseno/${activity.sourceFlowId}`}
                  >
                    Abrir flujo
                  </Link>
                  {activity.reusable ? (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      data-testid="activities-reuse"
                      disabled={!targetFlowId || busyId === activity.id}
                      onClick={() => handleReuse(activity)}
                    >
                      {busyId === activity.id ? "Agregando…" : "Usar en borrador"}
                    </button>
                  ) : null}
                </td>
              </tr>
            ))}
            {activities.length === 0 ? (
              <tr>
                <td colSpan={5} className="gestion-empty" data-testid="activities-empty">
                  No hay actividades para este cliente. Creá o confirmá un flujo con tareas para
                  reutilizarlas acá.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </section>
  );
}
