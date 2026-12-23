-- Repairs references that point at another client's rows (left by the demo tenant split).
-- Safe to run again: once repaired, no statement matches any row.

-- 1. Flow types: use the same-name type of the flow's client, copying it when there is none.
create temporary table wrong_flow_types as
select distinct refs.client_id, t.id as old_id, t.name, t.description
from (
  select client_id, flow_type_id as type_id from public.flows
  union all
  select client_id, definition ->> 'flowTypeId' from public.flows
) refs
join public.flow_types t on t.id = refs.type_id
where t.client_id <> refs.client_id;

insert into public.flow_types (id, name, description, client_id)
select distinct on (w.client_id, w.name) w.old_id || '_' || w.client_id, w.name, w.description, w.client_id
from wrong_flow_types w
where not exists (
  select 1 from public.flow_types t where t.client_id = w.client_id and t.name = w.name
)
order by w.client_id, w.name, w.old_id;

create temporary table flow_type_fixes as
select distinct on (w.client_id, w.old_id) w.client_id, w.old_id, t.id as new_id
from wrong_flow_types w
join public.flow_types t on t.client_id = w.client_id and t.name = w.name
order by w.client_id, w.old_id, t.created_at, t.id;

update public.flows f
set flow_type_id = x.new_id
from flow_type_fixes x
where f.client_id = x.client_id and f.flow_type_id = x.old_id;

update public.flows f
set definition = jsonb_set(f.definition, '{flowTypeId}', to_jsonb(x.new_id))
from flow_type_fixes x
where f.client_id = x.client_id and f.definition ->> 'flowTypeId' = x.old_id;

drop table flow_type_fixes;
drop table wrong_flow_types;

-- 2. Superseded flow: the right one cannot be guessed, so the link is cleared.
update public.flows f
set supersedes_flow_id = null
from public.flows parent
where parent.id = f.supersedes_flow_id and parent.client_id <> f.client_id;

update public.flows f
set definition = jsonb_set(f.definition, '{supersedesFlowId}', 'null'::jsonb)
from public.flows parent
where parent.id = f.definition ->> 'supersedesFlowId' and parent.client_id <> f.client_id;

-- 3. Record lineage: versions stay grouped under the lowest id of their own group.
with wrong as (
  select
    r.id,
    min(r.id) over (partition by r.client_id, r.definition_id, r.lineage_id) as new_lineage_id
  from public.master_records r
  join public.master_records root on root.id = r.lineage_id
  where root.client_id <> r.client_id
)
update public.master_records r
set lineage_id = wrong.new_lineage_id
from wrong
where r.id = wrong.id;

-- 4. Audit author from another client: drop the id, user_label keeps the name.
update public.master_audit a
set user_id = null
from public.app_users u
where u.id = a.user_id and u.client_id <> a.client_id;
