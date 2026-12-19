import { extractApiKeyFromRequest } from "@/lib/auth/api-key-header";
import { findActiveApiKeyByToken } from "@/lib/db/repository";
import type { ClientApiKeyRow } from "@/lib/supabase/types";

export { extractApiKeyFromRequest } from "@/lib/auth/api-key-header";

export async function resolveApiKeyFromRequest(
  request: Request,
): Promise<ClientApiKeyRow | null> {
  const token = extractApiKeyFromRequest(request);
  if (!token) return null;
  return findActiveApiKeyByToken(token);
}
