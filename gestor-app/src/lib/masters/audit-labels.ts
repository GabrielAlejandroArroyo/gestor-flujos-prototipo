/** Etiquetas de auditoría de maestros (alineadas al mock). */

export type MasterAuditArea = "flowType" | "entity" | "masterDefinition" | "masterRecord";
export type MasterAuditAction = "create" | "update" | "delete";

export function masterAuditAreaLabel(area: string): string {
  if (area === "flowType") return "Tipo de flujo";
  if (area === "entity") return "Entidad";
  if (area === "masterDefinition") return "Definición de maestros";
  if (area === "masterRecord") return "Registro de maestro";
  return area;
}

export function masterAuditActionLabel(action: string): string {
  if (action === "create") return "Alta";
  if (action === "update") return "Modificación";
  if (action === "delete") return "Baja";
  return action;
}
