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

-- 5. Entity payloads: a copy still names the original's id. Each old id maps to the client's
-- oldest entity carrying it. The map is built from the old payload ids, so they are rewritten last.
create temporary table entity_id_map as
select distinct on (e.client_id, e.payload ->> 'id')
  e.client_id, e.payload ->> 'id' as old_id, e.id as new_id
from public.entities e
where e.payload ->> 'id' is not null
  and not exists (
    select 1 from public.entities own
    where own.client_id = e.client_id and own.id = e.payload ->> 'id'
  )
order by e.client_id, e.payload ->> 'id', e.created_at, e.id;

-- 6. Record values are keyed by entity id. The old payload ids are the only link to the right
-- entity, so this must run before they are rewritten. A key maps to the entity listed in the
-- record's definition, which is not always the oldest copy.
create temporary table record_key_map as
select e.client_id, d.id as definition_id, e.payload ->> 'id' as old_id, min(e.id) as new_id
from public.master_definitions d
cross join lateral jsonb_array_elements_text(
  case when jsonb_typeof(d.entity_ids) = 'array' then d.entity_ids else '[]'::jsonb end
) as listed(entity_id)
join public.entities e on e.id = listed.entity_id and e.client_id = d.client_id
where e.payload ->> 'id' <> e.id
  and not exists (
    select 1 from public.entities own
    where own.client_id = e.client_id and own.id = e.payload ->> 'id'
  )
group by e.client_id, d.id, e.payload ->> 'id';

-- Renames the entity keys, and repoints reference values the same way as the attribute's
-- refEntityId below. A key is left alone when the new one is already taken.
create function pg_temp.remap_record_values(vals jsonb, owner_id text, def_id text)
returns jsonb language sql stable as $$
  select case when jsonb_typeof(vals) <> 'object' then vals else (
    select coalesce(jsonb_object_agg(
      coalesce(k.new_id, g.key),
      case when jsonb_typeof(g.value) <> 'object' then g.value else (
        select coalesce(jsonb_object_agg(a.key, coalesce(to_jsonb(m.new_id), a.value)), '{}'::jsonb)
        from jsonb_each(g.value) a
        left join entity_id_map m on m.client_id = owner_id and to_jsonb(m.old_id) = a.value
      ) end
    ), '{}'::jsonb)
    from jsonb_each(vals) g
    left join record_key_map k
      on k.client_id = owner_id and k.definition_id = def_id and k.old_id = g.key and not vals ? k.new_id
  ) end
$$;

update public.master_records r
set values = pg_temp.remap_record_values(r.values, r.client_id, r.definition_id)
where r.values is distinct from pg_temp.remap_record_values(r.values, r.client_id, r.definition_id);

with remapped as (
  select r.id, jsonb_agg(
    case when h.entry ? 'values'
    then jsonb_set(h.entry, '{values}', pg_temp.remap_record_values(h.entry -> 'values', r.client_id, r.definition_id))
    else h.entry end
    order by h.position
  ) as history
  from public.master_records r
  cross join lateral jsonb_array_elements(
    case when jsonb_typeof(r.history) = 'array' then r.history else '[]'::jsonb end
  ) with ordinality as h(entry, position)
  group by r.id
)
update public.master_records r
set history = remapped.history
from remapped
where r.id = remapped.id and r.history is distinct from remapped.history;

drop function pg_temp.remap_record_values(jsonb, text, text);
drop table record_key_map;

-- 7. Entity payload references, then the payload id itself.
update public.entities e
set payload = jsonb_set(e.payload, '{extendsBaseEntityId}', to_jsonb(m.new_id))
from entity_id_map m
where m.client_id = e.client_id and m.old_id = e.payload ->> 'extendsBaseEntityId';

update public.entities e
set payload = jsonb_set(e.payload, '{attributes}', (
  select jsonb_agg(
    case when m.new_id is null then a.attr
    else jsonb_set(a.attr, '{refEntityId}', to_jsonb(m.new_id)) end
    order by a.position
  )
  from jsonb_array_elements(e.payload -> 'attributes') with ordinality as a(attr, position)
  left join entity_id_map m on m.client_id = e.client_id and m.old_id = a.attr ->> 'refEntityId'
))
where exists (
  select 1
  from jsonb_array_elements(
    case when jsonb_typeof(e.payload -> 'attributes') = 'array' then e.payload -> 'attributes' else '[]'::jsonb end
  ) as a(attr)
  join entity_id_map m on m.client_id = e.client_id and m.old_id = a.attr ->> 'refEntityId'
);

update public.entities
set payload = jsonb_set(payload, '{id}', to_jsonb(id))
where payload ->> 'id' <> id;

drop table entity_id_map;
