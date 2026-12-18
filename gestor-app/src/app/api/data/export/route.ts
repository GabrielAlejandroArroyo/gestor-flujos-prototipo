import { getAppStateSnapshot } from "@/lib/db/repository";
import { appStateToMockExport } from "@/lib/mock/bootstrap";
import { NextResponse } from "next/server";

export async function GET(): Promise<NextResponse> {
  try {
    const payload = appStateToMockExport(getAppStateSnapshot());
    return NextResponse.json(payload);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error al exportar";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
