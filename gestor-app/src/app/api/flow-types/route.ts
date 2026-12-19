import { CLIENT_DEFAULT_ID } from "@/lib/auth/client-ids";
import { isAuthError, requireSessionAppUser } from "@/lib/auth/client-scope";
import { createId } from "@/lib/ids";
import {
  appendMasterAudit,
  deleteFlowType,
  listFlowTypes,
  saveFlowType,
} from "@/lib/db/repository";
import { NextResponse } from "next/server";

export async function GET(): Promise<NextResponse> {
  try {
    const auth = await requireSessionAppUser();
    if (isAuthError(auth)) return auth;
    const flowTypes = await listFlowTypes();
    return NextResponse.json({ flowTypes });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const auth = await requireSessionAppUser();
    if (isAuthError(auth)) return auth;
    const body = (await request.json()) as { name?: string; description?: string };
    const now = new Date().toISOString();
    const row = await saveFlowType({
      id: createId("flowType"),
      name: body.name?.trim() || "Tipo sin nombre",
      description: body.description?.trim() || null,
      client_id: auth.client_id ?? CLIENT_DEFAULT_ID,
      created_at: now,
      updated_at: now,
    });
    await appendMasterAudit({
      id: createId("masterAudit"),
      at: now,
      user_id: auth.id ?? null,
      user_label: auth.display_name ?? null,
      area: "flowType",
      action: "create",
      ref_id: row.id,
      label: row.name,
      detail: row.description ?? "",
      client_id: auth.client_id ?? CLIENT_DEFAULT_ID,
      created_at: now,
    });
    return NextResponse.json({ flowType: row }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(request: Request): Promise<NextResponse> {
  try {
    const auth = await requireSessionAppUser();
    if (isAuthError(auth)) return auth;
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id) return NextResponse.json({ error: "Falta id" }, { status: 400 });
    const existing = (await listFlowTypes()).find((ft) => ft.id === id);
    await deleteFlowType(id);
    if (existing) {
      const now = new Date().toISOString();
      await appendMasterAudit({
        id: createId("masterAudit"),
        at: now,
        user_id: auth.id ?? null,
        user_label: auth.display_name ?? null,
        area: "flowType",
        action: "delete",
        ref_id: id,
        label: existing.name,
        detail: "",
        client_id: auth.client_id ?? CLIENT_DEFAULT_ID,
        created_at: now,
      });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
