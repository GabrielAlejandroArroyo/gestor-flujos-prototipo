"use client";

import { statusLabel } from "@/lib/engine/core";
import type { FlowInstance } from "@/lib/engine/flow-types";
import {
  masterAuditActionLabel,
  masterAuditAreaLabel,
} from "@/lib/masters/audit-labels";
import type { MasterAuditRow } from "@/lib/supabase/types";
import { useEffect, useState } from "react";

function formatWhen(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("es-AR");
}

export default function ReporteClient(): React.ReactElement {
  const [instances, setInstances] = useState<FlowInstance[]>([]);
  const [audit, setAudit] = useState<MasterAuditRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function load(): Promise<void> {
      setLoading(true);
      setError(null);
      try {
        const [instRes, auditRes] = await Promise.all([
          fetch("/api/instances"),
          fetch("/api/master-audit?limit=100"),
        ]);
        const instJson = (await instRes.json()) as {
          instances?: FlowInstance[];
          error?: string;
        };
        const auditJson = (await auditRes.json()) as {
          audit?: MasterAuditRow[];
          error?: string;
        };
        if (!instRes.ok) throw new Error(instJson.error ?? "No se pudieron cargar las instancias");
        if (!auditRes.ok) throw new Error(auditJson.error ?? "No se pudo cargar la auditoría");
        if (cancelled) return;

        const finished = (instJson.instances ?? []).filter(
          (i) => i.status === "completada" || i.status === "cerrada_rechazo",
        );
        finished.sort((a, b) => {
          const aAt = a.finishedAt ?? a.startedAt;
          const bAt = b.finishedAt ?? b.startedAt;
          return new Date(bAt).getTime() - new Date(aAt).getTime();
        });
        setInstances(finished);
        setAudit(auditJson.audit ?? []);
      } catch (e: unknown) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Error");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="report-stack" data-testid="reporte-root">
      {error ? (
        <p style={{ color: "var(--danger)" }} data-testid="reporte-error">
          {error}
        </p>
      ) : null}
      {loading ? <p className="gestion-empty">Cargando reporte…</p> : null}

      <section className="panel" data-testid="reporte-instancias">
        <h2 className="panel-title">Instancias terminadas</h2>
        <p className="form-hint">
          Instancias de tu cliente que llegaron al fin (completadas o cerradas por rechazo).
        </p>
        <div className="catalog-table-wrap">
          <table className="data-table" data-testid="reporte-instancias-table">
            <thead>
              <tr>
                <th>Flujo</th>
                <th>Estado</th>
                <th>Inicio</th>
                <th>Fin</th>
              </tr>
            </thead>
            <tbody>
              {instances.map((inst) => (
                <tr
                  key={inst.id}
                  data-testid="reporte-instance-row"
                  data-instance-id={inst.id}
                  data-instance-status={inst.status}
                >
                  <td data-testid="reporte-instance-flow">{inst.flowName}</td>
                  <td>
                    <span
                      className={`badge badge-${inst.status === "completada" ? "completada" : "rechazada"}`}
                      data-testid="reporte-instance-status"
                    >
                      {statusLabel(inst.status)}
                    </span>
                  </td>
                  <td>{formatWhen(inst.startedAt)}</td>
                  <td>{formatWhen(inst.finishedAt)}</td>
                </tr>
              ))}
              {!loading && instances.length === 0 ? (
                <tr>
                  <td colSpan={4} className="gestion-empty">
                    Sin instancias terminadas. Ejecutá un flujo en Gestión hasta el final.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel" data-testid="reporte-maestros">
        <h2 className="panel-title">Cambios en maestros</h2>
        <p className="form-hint">
          Altas, bajas y modificaciones de tipos, entidades, definiciones y registros de tu cliente.
        </p>
        <div className="catalog-table-wrap">
          <table className="data-table" data-testid="reporte-audit-table">
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Usuario</th>
                <th>Área</th>
                <th>Acción</th>
                <th>Detalle</th>
              </tr>
            </thead>
            <tbody>
              {audit.map((row) => (
                <tr
                  key={row.id}
                  data-testid="reporte-audit-row"
                  data-audit-area={row.area}
                  data-audit-label={row.label ?? ""}
                >
                  <td>{formatWhen(row.at)}</td>
                  <td>{row.user_label ?? row.user_id ?? "—"}</td>
                  <td data-testid="reporte-audit-area">{masterAuditAreaLabel(row.area)}</td>
                  <td data-testid="reporte-audit-action">{masterAuditActionLabel(row.action)}</td>
                  <td data-testid="reporte-audit-detail">
                    <strong>{row.label ?? "—"}</strong>
                    {row.detail ? <div className="form-hint">{row.detail}</div> : null}
                  </td>
                </tr>
              ))}
              {!loading && audit.length === 0 ? (
                <tr>
                  <td colSpan={5} className="gestion-empty">
                    Sin cambios. Operá maestros en Maestros para ver auditoría aquí.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
