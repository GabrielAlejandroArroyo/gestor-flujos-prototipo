-- Issue #50: tenant-scoped INSERT/UPDATE/DELETE via JWT client_id (same helper as #49).

-- flows / instances
drop policy if exists flows_insert on public.flows;
drop policy if exists flows_update on public.flows;
drop policy if exists flows_delete on public.flows;
drop policy if exists instances_insert on public.instances;
drop policy if exists instances_update on public.instances;
drop policy if exists instances_delete on public.instances;

create policy flows_tenant_insert on public.flows
  for insert with check (client_id = public.gestor_jwt_client_id());
create policy flows_tenant_update on public.flows
  for update
  using (client_id = public.gestor_jwt_client_id())
  with check (client_id = public.gestor_jwt_client_id());
create policy flows_tenant_delete on public.flows
  for delete using (client_id = public.gestor_jwt_client_id());

create policy instances_tenant_insert on public.instances
  for insert with check (client_id = public.gestor_jwt_client_id());
create policy instances_tenant_update on public.instances
  for update
  using (client_id = public.gestor_jwt_client_id())
  with check (client_id = public.gestor_jwt_client_id());
create policy instances_tenant_delete on public.instances
  for delete using (client_id = public.gestor_jwt_client_id());

-- catalog / master tables
drop policy if exists flow_types_insert on public.flow_types;
drop policy if exists flow_types_update on public.flow_types;
drop policy if exists flow_types_delete on public.flow_types;
drop policy if exists entities_insert on public.entities;
drop policy if exists entities_update on public.entities;
drop policy if exists entities_delete on public.entities;
drop policy if exists master_definitions_insert on public.master_definitions;
drop policy if exists master_definitions_update on public.master_definitions;
drop policy if exists master_definitions_delete on public.master_definitions;
drop policy if exists master_records_insert on public.master_records;
drop policy if exists master_records_update on public.master_records;
drop policy if exists master_records_delete on public.master_records;
drop policy if exists master_audit_insert on public.master_audit;
drop policy if exists master_audit_update on public.master_audit;
drop policy if exists master_audit_delete on public.master_audit;
drop policy if exists app_users_insert on public.app_users;
drop policy if exists app_users_update on public.app_users;
drop policy if exists app_users_delete on public.app_users;
drop policy if exists client_api_keys_insert on public.client_api_keys;
drop policy if exists client_api_keys_update on public.client_api_keys;
drop policy if exists client_api_keys_delete on public.client_api_keys;
drop policy if exists clients_insert on public.clients;
drop policy if exists clients_update on public.clients;
drop policy if exists clients_delete on public.clients;

create policy flow_types_tenant_insert on public.flow_types
  for insert with check (client_id = public.gestor_jwt_client_id());
create policy flow_types_tenant_update on public.flow_types
  for update
  using (client_id = public.gestor_jwt_client_id())
  with check (client_id = public.gestor_jwt_client_id());
create policy flow_types_tenant_delete on public.flow_types
  for delete using (client_id = public.gestor_jwt_client_id());

create policy entities_tenant_insert on public.entities
  for insert with check (client_id = public.gestor_jwt_client_id());
create policy entities_tenant_update on public.entities
  for update
  using (client_id = public.gestor_jwt_client_id())
  with check (client_id = public.gestor_jwt_client_id());
create policy entities_tenant_delete on public.entities
  for delete using (client_id = public.gestor_jwt_client_id());

create policy master_definitions_tenant_insert on public.master_definitions
  for insert with check (client_id = public.gestor_jwt_client_id());
create policy master_definitions_tenant_update on public.master_definitions
  for update
  using (client_id = public.gestor_jwt_client_id())
  with check (client_id = public.gestor_jwt_client_id());
create policy master_definitions_tenant_delete on public.master_definitions
  for delete using (client_id = public.gestor_jwt_client_id());

create policy master_records_tenant_insert on public.master_records
  for insert with check (client_id = public.gestor_jwt_client_id());
create policy master_records_tenant_update on public.master_records
  for update
  using (client_id = public.gestor_jwt_client_id())
  with check (client_id = public.gestor_jwt_client_id());
create policy master_records_tenant_delete on public.master_records
  for delete using (client_id = public.gestor_jwt_client_id());

create policy master_audit_tenant_insert on public.master_audit
  for insert with check (
    client_id is not null
    and client_id = public.gestor_jwt_client_id()
  );
create policy master_audit_tenant_update on public.master_audit
  for update
  using (
    client_id is not null
    and client_id = public.gestor_jwt_client_id()
  )
  with check (
    client_id is not null
    and client_id = public.gestor_jwt_client_id()
  );
create policy master_audit_tenant_delete on public.master_audit
  for delete using (
    client_id is not null
    and client_id = public.gestor_jwt_client_id()
  );

create policy app_users_tenant_insert on public.app_users
  for insert with check (client_id = public.gestor_jwt_client_id());
create policy app_users_tenant_update on public.app_users
  for update
  using (client_id = public.gestor_jwt_client_id())
  with check (client_id = public.gestor_jwt_client_id());
create policy app_users_tenant_delete on public.app_users
  for delete using (client_id = public.gestor_jwt_client_id());

create policy client_api_keys_tenant_insert on public.client_api_keys
  for insert with check (client_id = public.gestor_jwt_client_id());
create policy client_api_keys_tenant_update on public.client_api_keys
  for update
  using (client_id = public.gestor_jwt_client_id())
  with check (client_id = public.gestor_jwt_client_id());
create policy client_api_keys_tenant_delete on public.client_api_keys
  for delete using (client_id = public.gestor_jwt_client_id());

create policy clients_tenant_insert on public.clients
  for insert with check (id = public.gestor_jwt_client_id());
create policy clients_tenant_update on public.clients
  for update
  using (id = public.gestor_jwt_client_id())
  with check (id = public.gestor_jwt_client_id());
create policy clients_tenant_delete on public.clients
  for delete using (id = public.gestor_jwt_client_id());