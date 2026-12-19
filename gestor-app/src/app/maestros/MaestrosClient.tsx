"use client";

import type { EntityRow, FlowTypeRow, MasterDefinitionRow, MasterRecordRow } from "@/lib/supabase/types";
import { useCallback, useEffect, useMemo, useState } from "react";

function entityName(entity: EntityRow): string {
  return String((entity.payload as { name?: string }).name ?? entity.id);
}

function recordLabel(record: MasterRecordRow): string {
  const values = record.values ?? {};
  if (typeof values.nombre === "string" && values.nombre.trim()) return values.nombre.trim();
  if (typeof values.name === "string" && values.name.trim()) return values.name.trim();
  const nested = Object.values(values).find(
    (v): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v),
  );
  if (nested) {
    const nestedName = nested.name ?? nested.nombre;
    if (typeof nestedName === "string" && nestedName.trim()) return nestedName.trim();
  }
  return record.id;
}

export default function MaestrosClient(): React.ReactElement {
  const [flowTypes, setFlowTypes] = useState<FlowTypeRow[]>([]);
  const [entities, setEntities] = useState<EntityRow[]>([]);
  const [definitions, setDefinitions] = useState<MasterDefinitionRow[]>([]);
  const [records, setRecords] = useState<MasterRecordRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [newTypeName, setNewTypeName] = useState("");
  const [newEntityName, setNewEntityName] = useState("");
  const [newDefinitionName, setNewDefinitionName] = useState("");
  const [newDefinitionEntityId, setNewDefinitionEntityId] = useState("");
  const [newRecordDefinitionId, setNewRecordDefinitionId] = useState("");
  const [newRecordName, setNewRecordName] = useState("");
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async (): Promise<void> => {
    const [ft, ent, defs, rec] = await Promise.all([
      fetch("/api/flow-types").then((r) => r.json()),
      fetch("/api/entities").then((r) => r.json()),
      fetch("/api/master-definitions").then((r) => r.json()),
      fetch("/api/master-records").then((r) => r.json()),
    ]);
    if (ft.error || ent.error || defs.error || rec.error) {
      throw new Error(
        String(ft.error ?? ent.error ?? defs.error ?? rec.error ?? "Error cargando maestros"),
      );
    }
    setFlowTypes(ft.flowTypes ?? []);
    setEntities(ent.entities ?? []);
    setDefinitions(defs.definitions ?? []);
    setRecords(rec.records ?? []);
  }, []);

  useEffect(() => {
    refresh()
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Error"))
      .finally(() => setLoading(false));
  }, [refresh]);

  const definitionNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const d of definitions) map.set(d.id, d.name);
    return map;
  }, [definitions]);

  async function addFlowType(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/flow-types", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newTypeName }),
      });
      if (!res.ok) {
        const json = (await res.json()) as { error?: string };
        setError(json.error ?? "Error");
        return;
      }
      setNewTypeName("");
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  async function addEntity(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/entities", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newEntityName.trim() }),
      });
      if (!res.ok) {
        const json = (await res.json()) as { error?: string };
        setError(json.error ?? "Error");
        return;
      }
      setNewEntityName("");
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  async function addDefinition(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/master-definitions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newDefinitionName.trim(),
          entityIds: newDefinitionEntityId ? [newDefinitionEntityId] : [],
        }),
      });
      const json = (await res.json()) as { definition?: MasterDefinitionRow; error?: string };
      if (!res.ok) {
        setError(json.error ?? "Error");
        return;
      }
      setNewDefinitionName("");
      setNewDefinitionEntityId("");
      await refresh();
      if (json.definition?.id) setNewRecordDefinitionId(json.definition.id);
    } finally {
      setBusy(false);
    }
  }

  async function addRecord(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!newRecordDefinitionId) {
      setError("Elegí una definición para el registro.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/master-records", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          definitionId: newRecordDefinitionId,
          values: { nombre: newRecordName.trim() },
        }),
      });
      if (!res.ok) {
        const json = (await res.json()) as { error?: string };
        setError(json.error ?? "Error");
        return;
      }
      setNewRecordName("");
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="panel">
        <p className="gestion-empty">Cargando maestros…</p>
      </div>
    );
  }

  return (
    <div className="maestros-layout">
      {error ? <p style={{ color: "var(--danger)" }}>{error}</p> : null}

      <section className="panel">
        <h2 className="panel-title">Tipos de flujo</h2>
        <form className="form-grid inline-form" onSubmit={addFlowType}>
          <input
            data-testid="flow-type-name"
            value={newTypeName}
            onChange={(e) => setNewTypeName(e.target.value)}
            placeholder="Nombre del tipo"
            required
          />
          <button
            type="submit"
            className="btn btn-primary"
            data-testid="flow-type-add"
            disabled={busy}
          >
            Agregar
          </button>
        </form>
        <ul className="simple-list" data-testid="flow-type-list">
          {flowTypes.map((ft) => (
            <li key={ft.id} data-testid={`flow-type-item-${ft.id}`}>
              <strong>{ft.name}</strong>
              {ft.description ? <span className="muted"> — {ft.description}</span> : null}
            </li>
          ))}
          {flowTypes.length === 0 ? (
            <li className="gestion-empty">Todavía no hay tipos. Creá el primero arriba.</li>
          ) : null}
        </ul>
      </section>

      <section className="panel">
        <h2 className="panel-title">Entidades ({entities.length})</h2>
        <form className="form-grid inline-form" onSubmit={addEntity}>
          <input
            data-testid="entity-name"
            value={newEntityName}
            onChange={(e) => setNewEntityName(e.target.value)}
            placeholder="Nombre de la entidad"
            required
          />
          <button type="submit" className="btn btn-primary" data-testid="entity-add" disabled={busy}>
            Agregar
          </button>
        </form>
        <ul className="simple-list" data-testid="entity-list">
          {entities.map((entity) => (
            <li key={entity.id} data-testid={`entity-item-${entity.id}`}>
              <strong>{entityName(entity)}</strong> <code>{entity.id}</code>
            </li>
          ))}
          {entities.length === 0 ? (
            <li className="gestion-empty">Todavía no hay entidades.</li>
          ) : null}
        </ul>
      </section>

      <section className="panel">
        <h2 className="panel-title">Definiciones de maestros ({definitions.length})</h2>
        <form className="form-grid" onSubmit={addDefinition}>
          <div className="form-row">
            <label htmlFor="definition-name">Nombre</label>
            <input
              id="definition-name"
              data-testid="definition-name"
              value={newDefinitionName}
              onChange={(e) => setNewDefinitionName(e.target.value)}
              placeholder="Nombre de la definición"
              required
            />
          </div>
          <div className="form-row">
            <label htmlFor="definition-entity">Entidad (opcional)</label>
            <select
              id="definition-entity"
              data-testid="definition-entity"
              value={newDefinitionEntityId}
              onChange={(e) => setNewDefinitionEntityId(e.target.value)}
            >
              <option value="">Sin entidad</option>
              {entities.map((entity) => (
                <option key={entity.id} value={entity.id}>
                  {entityName(entity)}
                </option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            className="btn btn-primary"
            data-testid="definition-add"
            disabled={busy}
          >
            Agregar definición
          </button>
        </form>
        <ul className="simple-list" data-testid="definition-list">
          {definitions.map((d) => (
            <li key={d.id} data-testid={`definition-item-${d.id}`}>
              <strong>{d.name}</strong>
              {d.description ? <span className="muted"> — {d.description}</span> : null}
            </li>
          ))}
          {definitions.length === 0 ? (
            <li className="gestion-empty">Todavía no hay definiciones.</li>
          ) : null}
        </ul>
      </section>

      <section className="panel">
        <h2 className="panel-title">Registros ({records.length})</h2>
        <form className="form-grid" onSubmit={addRecord}>
          <div className="form-row">
            <label htmlFor="record-definition">Definición</label>
            <select
              id="record-definition"
              data-testid="record-definition"
              value={newRecordDefinitionId}
              onChange={(e) => setNewRecordDefinitionId(e.target.value)}
              required
            >
              <option value="">Elegí una definición</option>
              {definitions.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
          <div className="form-row">
            <label htmlFor="record-name">Nombre del registro</label>
            <input
              id="record-name"
              data-testid="record-name"
              value={newRecordName}
              onChange={(e) => setNewRecordName(e.target.value)}
              placeholder="Ej. Banco Ciudad"
              required
            />
          </div>
          <button type="submit" className="btn btn-primary" data-testid="record-add" disabled={busy}>
            Agregar registro
          </button>
        </form>
        <ul className="simple-list" data-testid="record-list">
          {records.map((record) => (
            <li key={record.id} data-testid={`record-item-${record.id}`}>
              <strong>{recordLabel(record)}</strong>
              <span className="muted">
                {" "}
                — {definitionNameById.get(record.definition_id) ?? record.definition_id}
              </span>
            </li>
          ))}
          {records.length === 0 ? (
            <li className="gestion-empty">Todavía no hay registros.</li>
          ) : null}
        </ul>
      </section>
    </div>
  );
}
