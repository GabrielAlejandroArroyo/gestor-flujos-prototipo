-- New Supabase projects do not expose public tables to the Data API without grants.
-- The app signs in with its own cookie, not Supabase Auth, so access goes through anon.
-- Policies stay open (ADR 0002): anyone holding the publishable key can read and write.

grant usage on schema public to anon, authenticated;

grant select, insert, update, delete on
  public.clients,
  public.flows,
  public.instances,
  public.flow_types,
  public.entities,
  public.master_definitions,
  public.master_records,
  public.master_audit,
  public.app_users
to anon, authenticated;
