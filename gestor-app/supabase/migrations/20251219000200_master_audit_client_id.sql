-- Scope master audit rows to a client (ADR 0001). App-layer filters remain (ADR 0002).

alter table public.master_audit add column if not exists client_id text references public.clients (id);

update public.master_audit set client_id = 'client_default' where client_id is null;

alter table public.master_audit alter column client_id set not null;

create index if not exists master_audit_client_id_idx on public.master_audit (client_id);
create index if not exists master_audit_client_at_idx on public.master_audit (client_id, at desc);
