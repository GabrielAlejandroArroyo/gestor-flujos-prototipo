import { isAuthError, requireSessionAppUser } from "@/lib/auth/client-scope";
import { createId } from "@/lib/ids";
import {
  appendMasterAudit,
  deleteMasterRecord,
  listMasterDefinitions,
  listMasterRecords,
  saveMasterRecord,
} from "@/lib/db/repository";
import { NextResponse } from "next/server";

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const auth = await requireSessionAppUser();
    if (isAuthError(auth)) return auth;
    const definitionId = new URL(request.url).searchParams.get("definitionId") ?? undefined;
    const records = await listMasterRecords(definitionId);
    return NextResponse.json({ records });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const auth = await requireSessionAppUser();
    if (isAuthError(auth)) return auth;
    const body = (await request.json()) as {
      id?: string;
      definitionId: string;
      values: Record<string, unknown>;
    };
    const now = new Date().toISOString();
    const id = body.id ?? createId("masterRecord");
    const defs = await listMasterDefinitions();
    const def = defs.find((d) => d.id === body.definitionId);
    const row = await saveMasterRecord({
      id,
      definition_id: body.definitionId,
      lineage_id: id,
      status: "vigente",
      version: 1,
      values: body.values ?? {},
      history: [],
      client_id: auth.client_id,
      created_at: now,
      updated_at: now,
    });
    await appendMasterAudit({
      id: createId("masterAudit"),
      at: now,
      user_id: auth.id ?? null,
      user_label: auth.display_name ?? null,
      area: "masterRecord",
      action: body.id ? "update" : "create",
      ref_id: id,
      label: def?.name ?? "Maestro",
      detail: "v1",
      client_id: auth.client_id,
      created_at: now,
    });
    return NextResponse.json({ record: row }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(request: Request): Promise<NextResponse> {
  try {
    const auth = await requireSessionAppUser();
    if (isAuthError(auth)) return auth;
    const id = new URL(request.url).searchParams.get("id");
    if (!id) return NextResponse.json({ error: "Falta id" }, { status: 400 });
    await deleteMasterRecord(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
