-- Every business row carries its client (ADR 0001); instances were the only table without one.
-- The composite FK keeps an instance in the same client as its flow.

alter table public.flows
  add constraint flows_id_client_id_key unique (id, client_id);

alter table public.instances add column client_id text;

update public.instances i
set client_id = f.client_id
from public.flows f
where f.id = i.flow_id;

alter table public.instances alter column client_id set not null;

alter table public.instances
  add constraint instances_flow_client_fkey
  foreign key (flow_id, client_id)
  references public.flows (id, client_id) on delete restrict;

create index instances_client_id_idx on public.instances (client_id);
