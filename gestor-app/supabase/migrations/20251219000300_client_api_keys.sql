-- API keys per client for external tools (issue #16). Isolation stays in the app (ADR 0002 / 0004).

create table if not exists public.client_api_keys (
  id text primary key,
  client_id text not null references public.clients (id),
  name text not null,
  token text not null unique,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists client_api_keys_client_id_idx on public.client_api_keys (client_id);
create index if not exists client_api_keys_token_idx on public.client_api_keys (token);

alter table public.client_api_keys enable row level security;
create policy client_api_keys_all on public.client_api_keys for all using (true) with check (true);

grant select, insert, update, delete on public.client_api_keys to anon, authenticated;
