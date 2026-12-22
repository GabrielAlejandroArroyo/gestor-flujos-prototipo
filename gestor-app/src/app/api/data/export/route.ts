import { loadClientAppStateSnapshot } from "@/lib/db/client-snapshot";
import { appStateToMockExport } from "@/lib/mock/bootstrap";
import { requireSessionAppUser, isAuthError } from "@/lib/auth/client-scope";
import { NextResponse } from "next/server";

export async function GET(): Promise<NextResponse> {
  try {
    const auth = await requireSessionAppUser();
    if (isAuthError(auth)) return auth;
    const payload = appStateToMockExport(await loadClientAppStateSnapshot(auth.client_id), {
      omitPasswords: true,
    });
    return NextResponse.json(payload);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error al exportar";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}