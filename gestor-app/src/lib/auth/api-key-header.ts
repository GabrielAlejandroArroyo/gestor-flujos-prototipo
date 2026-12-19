/** Pure header parsing — no DB imports (safe for repository scope resolution). */

export function extractApiKeyFromHeaders(headers: Headers): string | null {
  const headerKey = headers.get("x-api-key")?.trim();
  if (headerKey) return headerKey;

  const auth = headers.get("authorization");
  if (!auth) return null;
  const match = /^Bearer\s+(.+)$/i.exec(auth.trim());
  if (!match) return null;
  const token = match[1]?.trim();
  return token || null;
}

export function extractApiKeyFromRequest(request: Request): string | null {
  return extractApiKeyFromHeaders(request.headers);
}
