import type { AppUserRow } from "@/lib/supabase/types";
import { NextResponse } from "next/server";
import { getSessionAppUser } from "@/lib/auth/session";

export function unauthorizedJson(): NextResponse {
  return NextResponse.json({ error: "No autorizado." }, { status: 401 });
}

/** Returns the session user or a 401 response (for route handlers). */
export async function requireSessionAppUser(): Promise<AppUserRow | NextResponse> {
  const user = await getSessionAppUser();
  if (!user?.active || !user.login_allowed) return unauthorizedJson();
  if (!user.client_id) return unauthorizedJson();
  return user;
}

export function isAuthError(result: AppUserRow | NextResponse): result is NextResponse {
  return result instanceof NextResponse;
}