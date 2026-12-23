-- Issue #49: tenant-scoped SELECT via JWT claim client_id.
-- service_role still bypasses RLS (Supabase); anon/authenticated keep revoked on tables (#32, #46).
-- Open write policies remain until #50; the app filters reads and writes with service_role (ADR 0002).

create or replace function public.gestor_jwt_client_id()
returns text
language sql
stable
set search_path = public, auth
as $$
  select nullif(
    coalesce(
      nullif(auth.jwt() ->> 'client_id', ''),
      nullif(current_setting('gestor.client_id', true), '')
    ),
    ''
  );
$$;

-- flows / instances
drop policy if exists flows_read_all on public.flows;
drop policy if exists flows_write_all on public.flows;
drop policy if exists instances_read_all on public.instances;
drop policy if exists instances_write_all on public.instances;

create policy flows_tenant_select on public.flows
  for select using (client_id = public.gestor_jwt_client_id());

create policy flows_insert on public.flows for insert with check (true);
create policy flows_update on public.flows for update using (true) with check (true);
create policy flows_delete on public.flows for delete using (true);

create policy instances_tenant_select on public.instances
  for select using (client_id = public.gestor_jwt_client_id());

create policy instances_insert on public.instances for insert with check (true);
create policy instances_update on public.instances for update using (true) with check (true);
create policy instances_delete on public.instances for delete using (true);

-- client-scoped master / catalog tables
drop policy if exists flow_types_all on public.flow_types;
drop policy if exists entities_all on public.entities;
drop policy if exists master_definitions_all on public.master_definitions;
drop policy if exists master_records_all on public.master_records;
drop policy if exists master_audit_all on public.master_audit;
drop policy if exists app_users_all on public.app_users;
drop policy if exists client_api_keys_all on public.client_api_keys;
drop policy if exists clients_all on public.clients;

create policy flow_types_tenant_select on public.flow_types
  for select using (client_id = public.gestor_jwt_client_id());
create policy flow_types_insert on public.flow_types for insert with check (true);
create policy flow_types_update on public.flow_types for update using (true) with check (true);
create policy flow_types_delete on public.flow_types for delete using (true);

create policy entities_tenant_select on public.entities
  for select using (client_id = public.gestor_jwt_client_id());
create policy entities_insert on public.entities for insert with check (true);
create policy entities_update on public.entities for update using (true) with check (true);
create policy entities_delete on public.entities for delete using (true);

create policy master_definitions_tenant_select on public.master_definitions
  for select using (client_id = public.gestor_jwt_client_id());
create policy master_definitions_insert on public.master_definitions for insert with check (true);
create policy master_definitions_update on public.master_definitions for update using (true) with check (true);
create policy master_definitions_delete on public.master_definitions for delete using (true);

create policy master_records_tenant_select on public.master_records
  for select using (client_id = public.gestor_jwt_client_id());
create policy master_records_insert on public.master_records for insert with check (true);
create policy master_records_update on public.master_records for update using (true) with check (true);
create policy master_records_delete on public.master_records for delete using (true);

create policy master_audit_tenant_select on public.master_audit
  for select using (
    client_id is not null
    and client_id = public.gestor_jwt_client_id()
  );
create policy master_audit_insert on public.master_audit for insert with check (true);
create policy master_audit_update on public.master_audit for update using (true) with check (true);
create policy master_audit_delete on public.master_audit for delete using (true);

create policy app_users_tenant_select on public.app_users
  for select using (client_id = public.gestor_jwt_client_id());
create policy app_users_insert on public.app_users for insert with check (true);
create policy app_users_update on public.app_users for update using (true) with check (true);
create policy app_users_delete on public.app_users for delete using (true);

create policy client_api_keys_tenant_select on public.client_api_keys
  for select using (client_id = public.gestor_jwt_client_id());
create policy client_api_keys_insert on public.client_api_keys for insert with check (true);
create policy client_api_keys_update on public.client_api_keys for update using (true) with check (true);
create policy client_api_keys_delete on public.client_api_keys for delete using (true);

create policy clients_tenant_select on public.clients
  for select using (id = public.gestor_jwt_client_id());
create policy clients_insert on public.clients for insert with check (true);
create policy clients_update on public.clients for update using (true) with check (true);
create policy clients_delete on public.clients for delete using (true);