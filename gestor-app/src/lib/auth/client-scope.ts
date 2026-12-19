import type { AppUserRow, ClientApiKeyRow } from "@/lib/supabase/types";
import { NextResponse } from "next/server";
import { resolveApiKeyFromRequest } from "@/lib/auth/api-key";
import { enterClientScope } from "@/lib/auth/request-scope";
import { getSessionAppUser } from "@/lib/auth/session";

export function unauthorizedJson(): NextResponse {
  return NextResponse.json({ error: "No autorizado." }, { status: 401 });
}

export type ClientAccess =
  | { kind: "session"; user: AppUserRow; clientId: string }
  | { kind: "api_key"; key: ClientApiKeyRow; clientId: string };

/** Returns the session user or a 401 response (for route handlers). */
export async function requireSessionAppUser(): Promise<AppUserRow | NextResponse> {
  const user = await getSessionAppUser();
  if (!user?.active || !user.login_allowed) return unauthorizedJson();
  if (!user.client_id) return unauthorizedJson();
  enterClientScope({ clientId: user.client_id, source: "session" });
  return user;
}

/**
 * Session cookie or client API key. Sets request client scope for repository filters.
 * Prefer this on routes that external tools may call (consultar / iniciar flujo).
 */
export async function requireClientAccess(request: Request): Promise<ClientAccess | NextResponse> {
  const apiKey = await resolveApiKeyFromRequest(request);
  if (apiKey) {
    enterClientScope({ clientId: apiKey.client_id, source: "api_key" });
    return { kind: "api_key", key: apiKey, clientId: apiKey.client_id };
  }

  const user = await getSessionAppUser();
  if (!user?.active || !user.login_allowed) return unauthorizedJson();
  if (!user.client_id) return unauthorizedJson();
  enterClientScope({ clientId: user.client_id, source: "session" });
  return { kind: "session", user, clientId: user.client_id };
}

export function isAuthError(
  result: AppUserRow | ClientAccess | NextResponse,
): result is NextResponse {
  return result instanceof NextResponse;
}
