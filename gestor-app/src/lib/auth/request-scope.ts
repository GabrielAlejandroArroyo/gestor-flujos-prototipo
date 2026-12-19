import { cache } from "react";

export interface RequestClientScope {
  clientId: string;
  source: "session" | "api_key";
}

/**
 * Request-scoped auth bag (React cache). Survives awaits in App Router route handlers
 * more reliably than AsyncLocalStorage.enterWith in this Next setup.
 */
const getScopeBag = cache((): { current: RequestClientScope | null } => ({
  current: null,
}));

/** Sets client scope for the rest of this request. */
export function enterClientScope(scope: RequestClientScope): void {
  getScopeBag().current = scope;
}

export function getRequestClientScope(): RequestClientScope | undefined {
  return getScopeBag().current ?? undefined;
}

export function getRequestScopedClientId(): string | null {
  return getScopeBag().current?.clientId ?? null;
}
