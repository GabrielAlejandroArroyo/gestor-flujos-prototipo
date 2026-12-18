-- Multi-tenant client scoping (demo login + app-layer filters).

create table if not exists public.clients (
  id text primary key,
  name text not null,
  slug text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

insert into public.clients (id, name, slug)
values ('client_default', 'Cliente por defecto', 'default')
on conflict (id) do nothing;

alter table public.app_users add column if not exists client_id text references public.clients (id);
alter table public.flows add column if not exists client_id text references public.clients (id);
alter table public.flow_types add column if not exists client_id text references public.clients (id);
alter table public.entities add column if not exists client_id text references public.clients (id);
alter table public.master_definitions add column if not exists client_id text references public.clients (id);
alter table public.master_records add column if not exists client_id text references public.clients (id);

update public.app_users set client_id = 'client_default' where client_id is null;
update public.flows set client_id = 'client_default' where client_id is null;
update public.flow_types set client_id = 'client_default' where client_id is null;
update public.entities set client_id = 'client_default' where client_id is null;
update public.master_definitions set client_id = 'client_default' where client_id is null;
update public.master_records set client_id = 'client_default' where client_id is null;

alter table public.app_users alter column client_id set not null;
alter table public.flows alter column client_id set not null;
alter table public.flow_types alter column client_id set not null;
alter table public.entities alter column client_id set not null;
alter table public.master_definitions alter column client_id set not null;
alter table public.master_records alter column client_id set not null;

create index if not exists app_users_client_id_idx on public.app_users (client_id);
create index if not exists flows_client_id_idx on public.flows (client_id);
create index if not exists flow_types_client_id_idx on public.flow_types (client_id);
create index if not exists entities_client_id_idx on public.entities (client_id);
create index if not exists master_definitions_client_id_idx on public.master_definitions (client_id);
create index if not exists master_records_client_id_idx on public.master_records (client_id);

alter table public.clients enable row level security;
create policy clients_all on public.clients for all using (true) with check (true);