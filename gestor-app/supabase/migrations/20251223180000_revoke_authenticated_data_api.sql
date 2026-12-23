-- App auth uses custom cookie + service_role server-side, not Supabase Auth JWT on data tables.
-- Open RLS policies are not a second line of defense until tenant policies exist (ADR 0002).

revoke all on table public.clients from authenticated;
revoke all on table public.flows from authenticated;
revoke all on table public.instances from authenticated;
revoke all on table public.flow_types from authenticated;
revoke all on table public.entities from authenticated;
revoke all on table public.master_definitions from authenticated;
revoke all on table public.master_records from authenticated;
revoke all on table public.master_audit from authenticated;
revoke all on table public.app_users from authenticated;
revoke all on table public.client_api_keys from authenticated;

revoke usage on schema public from authenticated;