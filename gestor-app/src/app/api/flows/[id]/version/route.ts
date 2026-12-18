import { isAuthError, requireSessionAppUser } from "@/lib/auth/client-scope";
import { versionFlow } from "@/lib/db/repository";
import { NextResponse } from "next/server";

type RouteCtx = { params: Promise<{ id: string }> };

export async function POST(_request: Request, ctx: RouteCtx): Promise<NextResponse> {
  try {
    const auth = await requireSessionAppUser();
    if (isAuthError(auth)) return auth;
    const { id } = await ctx.params;
    const result = await versionFlow(id);
    if (result.error) {
      return NextResponse.json(
        { error: result.error, existingDraftId: result.existingDraftId },
        { status: 400 },
      );
    }
    return NextResponse.json({ flow: result.flow }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
