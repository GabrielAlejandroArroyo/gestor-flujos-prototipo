-- Hotfix: server uses service_role (SUPABASE_SERVICE_ROLE_KEY); anon stays closed (issue #32).
-- Tenant isolation remains in the app (ADR 0002).

grant usage on schema public to service_role;

grant select, insert, update, delete on
  public.clients,
  public.flows,
  public.instances,
  public.flow_types,
  public.entities,
  public.master_definitions,
  public.master_records,
  public.master_audit,
  public.app_users,
  public.client_api_keys
to service_role;