import { isMemoryDbForced } from "@/lib/supabase/server";

/** Never true in production; elsewhere only when tests force the in-memory database. */
export function isTestBootstrapEnabled(): boolean {
  if (process.env.NODE_ENV === "production") return false;
  return isMemoryDbForced();
}
