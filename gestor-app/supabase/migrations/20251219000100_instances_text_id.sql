-- Align instances.id with the app's text ids (inst_xxx), matching flows.id and instances.flow_id.

alter table public.instances
  alter column id drop default,
  alter column id type text using id::text;
