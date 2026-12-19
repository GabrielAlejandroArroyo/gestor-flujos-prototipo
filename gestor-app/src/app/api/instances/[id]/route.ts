import { isAuthError, requireClientAccess } from "@/lib/auth/client-scope";
import { getInstance } from "@/lib/db/repository";
import { NextResponse } from "next/server";

type RouteCtx = { params: Promise<{ id: string }> };

export async function GET(request: Request, ctx: RouteCtx): Promise<NextResponse> {
  try {
    const auth = await requireClientAccess(request);
    if (isAuthError(auth)) return auth;
    const { id } = await ctx.params;
    const instance = await getInstance(id);
    if (!instance) return NextResponse.json({ error: "No encontrado" }, { status: 404 });
    return NextResponse.json({ instance });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error al consultar instancia";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
