import { isAuthError, requireSessionAppUser } from "@/lib/auth/client-scope";
import { buildActivityCatalog } from "@/lib/activities/catalog";
import { listFlows } from "@/lib/db/repository";
import { NextResponse } from "next/server";

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const auth = await requireSessionAppUser();
    if (isAuthError(auth)) return auth;
    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q") ?? undefined;
    const flows = await listFlows();
    const activities = buildActivityCatalog(flows, q);
    return NextResponse.json({ activities });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error al listar actividades";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
