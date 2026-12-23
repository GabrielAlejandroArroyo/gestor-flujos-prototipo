/** Must match tables revoked in the newest *_revoke_anon*.sql migration. */
export const SUPABASE_DATA_TABLES = [
  "clients",
  "flows",
  "instances",
  "flow_types",
  "entities",
  "master_definitions",
  "master_records",
  "master_audit",
  "app_users",
  "client_api_keys",
] as const;