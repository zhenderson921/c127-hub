-- Promise Serves children, by Zane's choice (2026-12-03): each child's name and type,
-- under the family Promise Serves had them in. No email, phone or address is kept.
-- Staff and coaches can read them, like the rest of the archive.

create table public.ps_children (
  id text not null,
  family_ps_id text not null default '',
  first_name text,
  last_name text,
  child_type text,
  created_at timestamptz,
  primary key (id, family_ps_id)
);
create index on public.ps_children (family_ps_id);
alter table public.ps_children enable row level security;
create policy team_read on public.ps_children for select to authenticated using (public.is_team());
revoke all on public.ps_children from anon;

create or replace function public.import_promise_serves(kind text, rows jsonb) returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if not public.is_team() then raise exception 'Only C127 staff can load Promise Serves'; end if;
  if kind not in ('ps_churches','ps_families','ps_people','ps_links','ps_teams','ps_team_members','ps_events','ps_event_teams','ps_event_people','ps_messages','ps_message_links','ps_children') then
    raise exception 'Unknown Promise Serves table %', kind;
  end if;
  execute format('insert into public.%I select * from jsonb_populate_recordset(null::public.%I, $1) on conflict do nothing', kind, kind) using rows;
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.remove_promise_serves() returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Only an admin can remove the Promise Serves archive'; end if;
  truncate ps_churches, ps_families, ps_people, ps_links, ps_teams, ps_team_members, ps_events, ps_event_teams, ps_event_people, ps_messages, ps_message_links, ps_children;
end $$;

create or replace function public.ps_family_history(fid uuid) returns jsonb
language sql stable security invoker set search_path = public as $$
  with fam as (select * from ps_families where family_id = fid)
  select jsonb_build_object(
    'families', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'status', status, 'since', created_at, 'closed', closed_at, 'church', (select name from ps_churches c where c.id = fam.church_ps_id))) from fam), '[]'),
    'children', coalesce((
      select jsonb_agg(jsonb_build_object('name', trim(coalesce(first_name, '') || ' ' || coalesce(last_name, '')), 'type', child_type) order by child_type, first_name)
      from ps_children where family_ps_id in (select id from fam)
    ), '[]'),
    'notes', coalesce((
      select jsonb_agg(jsonb_build_object('at', coalesce(e->>'date_start', e->>'date_add'), 'note', e->>'tp_note') order by coalesce(e->>'date_start', e->>'date_add') desc)
      from fam, jsonb_array_elements(case when jsonb_typeof(fam.timeline) = 'array' then fam.timeline else '[]'::jsonb end) e
      where coalesce(trim(e->>'tp_note'), '') <> ''
    ), '[]'),
    'teams', coalesce((
      select jsonb_agg(jsonb_build_object('id', t.id, 'team', t.name, 'stage', t.stage, 'from', t.started_on, 'to', t.ended_on, 'update', t.family_update,
        'members', (select count(distinct person_ps_id) from ps_team_members m where m.team_ps_id = t.id),
        'events', (select count(*) from ps_event_teams et where et.team_ps_id = t.id)) order by t.started_on desc nulls last)
      from ps_teams t where t.family_ps_id in (select id from fam)
    ), '[]'),
    'messages', coalesce((
      select jsonb_agg(jsonb_build_object('id', m.id, 'kind', x.kind, 'at', m.sent_at, 'by', m.author_name, 'body', m.body) order by m.sent_at desc)
      from (select message_ps_id, min(kind) as kind from ps_message_links where target_ps_id in (select t.id from ps_teams t where t.family_ps_id in (select id from fam)) group by 1) x
      join ps_messages m on m.id = x.message_ps_id
    ), '[]')
  )
$$;
