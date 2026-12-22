-- Issue #32: close direct Data API access for the anon role.
-- The app uses service_role (SUPABASE_SERVICE_ROLE_KEY); tenant isolation remains in the app (ADR 0002).
-- authenticated grants from prior migrations are unchanged.

revoke all on table public.clients from anon;
revoke all on table public.flows from anon;
revoke all on table public.instances from anon;
revoke all on table public.flow_types from anon;
revoke all on table public.entities from anon;
revoke all on table public.master_definitions from anon;
revoke all on table public.master_records from anon;
revoke all on table public.master_audit from anon;
revoke all on table public.app_users from anon;
revoke all on table public.client_api_keys from anon;

revoke usage on schema public from anon;