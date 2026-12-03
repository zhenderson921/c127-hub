-- Promise Serves as history.
--
-- The Promise Serves export is kept in its own ps_* tables, apart from the hub's
-- records, so it can be shown, hidden or removed without touching anything staff
-- have entered. Each archive record is tied to a hub record when one matches
-- (person by email, church by name, family through its adults); nothing in the
-- hub's own tables is changed by loading or removing it.
--
-- Children's records in the export are not loaded.
--
-- Loading:  node scripts/promise-serves.mjs --load   (runs import_promise_serves,
--           then link_promise_serves). Running it again adds only what is missing.
-- Removing: select remove_promise_serves();   (admins; empties every ps_* table)

create table public.ps_churches (
  id text primary key,
  name text not null,
  campus text,
  phone text,
  street text,
  city text,
  state text,
  zip text,
  partner_type text,
  created_at timestamptz,
  church_id uuid references public.churches (id) on delete set null
);

create table public.ps_families (
  id text primary key,
  name text not null,
  status text,
  church_ps_id text,
  created_at timestamptz,
  closed_at timestamptz,
  timeline jsonb,
  family_id uuid references public.families (id) on delete set null
);

create table public.ps_people (
  id text primary key,
  first_name text,
  last_name text,
  email text,
  phone text,
  street text,
  city text,
  state text,
  zip text,
  contact_type text,
  home_church_ps_id text,
  created_at timestamptz,
  person_id uuid references public.people (id) on delete set null
);

-- What a person was to a church or family in Promise Serves ("Volunteer", "Foster Mom" ...).
create table public.ps_links (
  person_ps_id text not null,
  org_ps_id text not null,
  label text not null default '',
  primary key (person_ps_id, org_ps_id, label)
);

-- Care Communities ("Ministry Teams").
create table public.ps_teams (
  id text primary key,
  name text,
  stage text,
  family_ps_id text,
  church_ps_id text,
  created_at timestamptz,
  started_on date,
  ended_on date,
  family_update text
);

create table public.ps_team_members (
  person_ps_id text not null,
  team_ps_id text not null,
  label text not null default '',
  primary key (person_ps_id, team_ps_id, label)
);

-- Meals, trainings, babysitting and the rest.
create table public.ps_events (
  id text primary key,
  name text,
  kind text,
  starts_at timestamptz,
  ends_at timestamptz,
  organizer text,
  church_ps_id text,
  is_virtual boolean,
  created_at timestamptz
);

create table public.ps_event_teams (
  event_ps_id text not null,
  team_ps_id text not null,
  primary key (event_ps_id, team_ps_id)
);

create table public.ps_event_people (
  person_ps_id text not null,
  event_ps_id text not null,
  label text not null default '',
  primary key (person_ps_id, event_ps_id, label)
);

-- Messages and notes. One message can go to many people and to a Care Community,
-- so who or what it was about is in ps_message_links (target is a person-, team- or
-- church- id). Family notes in the export carry no family, so they have no link.
create table public.ps_messages (
  id text primary key,
  body text,
  sent_at timestamptz,
  author_name text
);

create table public.ps_message_links (
  message_ps_id text not null,
  target_ps_id text not null,
  kind text not null default '',
  primary key (message_ps_id, target_ps_id, kind)
);

create index on public.ps_people (person_id);
create index on public.ps_people (lower(email));
create index on public.ps_churches (church_id);
create index on public.ps_families (family_id);
create index on public.ps_links (org_ps_id);
create index on public.ps_teams (family_ps_id);
create index on public.ps_teams (church_ps_id);
create index on public.ps_team_members (team_ps_id);
create index on public.ps_event_teams (team_ps_id);
create index on public.ps_event_people (event_ps_id);
create index on public.ps_message_links (target_ps_id);

do $$
declare t text;
begin
  foreach t in array array['ps_churches','ps_families','ps_people','ps_links','ps_teams','ps_team_members','ps_events','ps_event_teams','ps_event_people','ps_messages','ps_message_links'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy team_read on public.%I for select to authenticated using (public.is_team())', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Loading
-- ---------------------------------------------------------------------------
create function public.import_promise_serves(kind text, rows jsonb) returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if not public.is_team() then raise exception 'Only C127 staff can load Promise Serves'; end if;
  if kind not in ('ps_churches','ps_families','ps_people','ps_links','ps_teams','ps_team_members','ps_events','ps_event_teams','ps_event_people','ps_messages','ps_message_links') then
    raise exception 'Unknown Promise Serves table %', kind;
  end if;
  execute format('insert into public.%I select * from jsonb_populate_recordset(null::public.%I, $1) on conflict do nothing', kind, kind) using rows;
  get diagnostics n = row_count;
  return n;
end $$;

-- A church name boiled down for matching, the same way the spreadsheet preload does it.
create function public.ps_core(v text) returns text
language sql immutable as $$
  select coalesce(string_agg(w, '' order by i), '')
  from (
    select i, case w when 'orl' then 'orlando' when 'wp' then 'winterpark' when 'wg' then 'wintergarden' when 'lm' then 'lakemary' else w end as w
    from unnest(string_to_array(trim(regexp_replace(replace(lower(coalesce(v, '')), '&', ' and '), '[^a-z0-9]+', ' ', 'g')), ' ')) with ordinality as x(w, i)
  ) words
  where w <> '' and w not in ('the', 'of', 'church')
$$;

-- Ties archive records to hub records where they match. Only fills blanks, so a
-- link someone has corrected stays. Safe to run again after the hub changes.
create function public.link_promise_serves() returns jsonb
language plpgsql security definer set search_path = public as $$
declare p integer; c integer; f integer;
begin
  if not public.is_team() then raise exception 'Only C127 staff can do this'; end if;

  -- People: the one hub person with the same email.
  update ps_people s set person_id = m.id
  from (
    select lower(trim(email)) as e, min(id::text)::uuid as id
    from people where coalesce(trim(email), '') <> ''
    group by lower(trim(email)) having count(*) = 1
  ) m
  where s.person_id is null and lower(trim(s.email)) = m.e;
  get diagnostics p = row_count;

  -- Churches: same name and campus, else the one hub church (or alias) with that name.
  with hub as (
    select id, ps_core(name) as n, ps_core(name || ' ' || coalesce(campus, '')) as nc from churches
    union all
    select church_id, ps_core(alias), ps_core(alias) from church_aliases
  ),
  pick as (
    select s.id as ps_id,
      coalesce(
        (select min(h.id::text)::uuid from hub h where h.nc = ps_core(s.name || ' ' || coalesce(s.campus, '')) having count(distinct h.id) = 1),
        (select min(h.id::text)::uuid from hub h where h.n = ps_core(s.name) having count(distinct h.id) = 1)
      ) as church_id
    from ps_churches s where s.church_id is null
  )
  update ps_churches s set church_id = pick.church_id from pick where pick.ps_id = s.id and pick.church_id is not null;
  get diagnostics c = row_count;

  -- Families: the hub family that most of its matched adults belong to.
  with votes as (
    select l.org_ps_id as ps_id, fm.family_id, count(*) as n
    from ps_links l
    join ps_people pp on pp.id = l.person_ps_id and pp.person_id is not null
    join family_members fm on fm.person_id = pp.person_id
    where l.org_ps_id in (select id from ps_families where family_id is null)
    group by 1, 2
  ),
  best as (select distinct on (ps_id) ps_id, family_id from votes order by ps_id, n desc)
  update ps_families s set family_id = best.family_id from best where best.ps_id = s.id;
  get diagnostics f = row_count;

  return jsonb_build_object('people', p, 'churches', c, 'families', f);
end $$;

-- Empties the archive. The hub's own records are not touched.
create function public.remove_promise_serves() returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Only an admin can remove the Promise Serves archive'; end if;
  truncate ps_churches, ps_families, ps_people, ps_links, ps_teams, ps_team_members, ps_events, ps_event_teams, ps_event_people, ps_messages, ps_message_links;
end $$;

-- ---------------------------------------------------------------------------
-- Reading: one call per record page
-- ---------------------------------------------------------------------------

-- Everything Promise Serves knew about the archive people given.
create function public.ps_person_history(ids text[]) returns jsonb
language sql stable security invoker set search_path = public as $$
  select jsonb_build_object(
    'people', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', trim(coalesce(first_name, '') || ' ' || coalesce(last_name, '')), 'email', email, 'type', contact_type, 'since', created_at) order by created_at) from ps_people where id = any(ids)), '[]'),
    'roles', coalesce((
      select jsonb_agg(jsonb_build_object('label', l.label, 'org', coalesce(c.name || coalesce(' (' || nullif(c.campus, '') || ')', ''), f.name), 'kind', case when c.id is not null then 'church' else 'family' end, 'churchId', c.church_id, 'familyId', f.family_id) order by l.label)
      from ps_links l left join ps_churches c on c.id = l.org_ps_id left join ps_families f on f.id = l.org_ps_id
      where l.person_ps_id = any(ids) and (c.id is not null or f.id is not null)
    ), '[]'),
    'teams', coalesce((
      select jsonb_agg(jsonb_build_object('label', m.label, 'team', t.name, 'stage', t.stage, 'from', t.started_on, 'to', t.ended_on, 'familyId', f.family_id, 'family', f.name) order by t.started_on desc nulls last)
      from ps_team_members m join ps_teams t on t.id = m.team_ps_id left join ps_families f on f.id = t.family_ps_id
      where m.person_ps_id = any(ids)
    ), '[]'),
    'events', coalesce((
      select jsonb_agg(jsonb_build_object('kind', kind, 'label', label, 'count', n, 'first', first, 'last', last) order by n desc)
      from (
        select e.kind, ep.label, count(*) as n, min(e.starts_at) as first, max(e.starts_at) as last
        from ps_event_people ep join ps_events e on e.id = ep.event_ps_id
        where ep.person_ps_id = any(ids) group by 1, 2
      ) x
    ), '[]'),
    'messages', coalesce((
      select jsonb_agg(jsonb_build_object('id', m.id, 'kind', x.kind, 'at', m.sent_at, 'by', m.author_name, 'body', m.body) order by m.sent_at desc)
      from (select message_ps_id, min(kind) as kind from ps_message_links where target_ps_id = any(ids) group by 1) x
      join ps_messages m on m.id = x.message_ps_id
    ), '[]')
  )
$$;

create function public.ps_family_history(fid uuid) returns jsonb
language sql stable security invoker set search_path = public as $$
  with fam as (select * from ps_families where family_id = fid)
  select jsonb_build_object(
    'families', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'status', status, 'since', created_at, 'closed', closed_at, 'church', (select name from ps_churches c where c.id = fam.church_ps_id))) from fam), '[]'),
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

create function public.ps_church_history(cid uuid) returns jsonb
language sql stable security invoker set search_path = public as $$
  with ch as (select id from ps_churches where church_id = cid)
  select jsonb_build_object(
    'linked', (select count(*) from ch),
    'people', coalesce((
      select jsonb_agg(jsonb_build_object('psId', p.id, 'name', trim(coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')), 'personId', p.person_id, 'labels', x.labels) order by p.last_name, p.first_name)
      from (select person_ps_id, array_agg(distinct label) as labels from ps_links where org_ps_id in (select id from ch) group by 1) x
      join ps_people p on p.id = x.person_ps_id
    ), '[]'),
    'teams', coalesce((
      select jsonb_agg(jsonb_build_object('team', t.name, 'stage', t.stage, 'from', t.started_on, 'to', t.ended_on, 'familyId', f.family_id) order by t.started_on desc nulls last)
      from ps_teams t left join ps_families f on f.id = t.family_ps_id where t.church_ps_id in (select id from ch)
    ), '[]'),
    'messages', coalesce((
      select jsonb_agg(jsonb_build_object('id', m.id, 'kind', x.kind, 'at', m.sent_at, 'by', m.author_name, 'body', m.body) order by m.sent_at desc)
      from (select message_ps_id, min(kind) as kind from ps_message_links where target_ps_id in (select id from ch) group by 1) x
      join ps_messages m on m.id = x.message_ps_id
    ), '[]')
  )
$$;

revoke all on function public.import_promise_serves(text, jsonb), public.link_promise_serves(), public.remove_promise_serves() from public, anon;
grant execute on function public.import_promise_serves(text, jsonb), public.link_promise_serves(), public.remove_promise_serves() to authenticated;
revoke all on function public.ps_person_history(text[]), public.ps_family_history(uuid), public.ps_church_history(uuid) from public, anon;
grant execute on function public.ps_person_history(text[]), public.ps_family_history(uuid), public.ps_church_history(uuid) to authenticated;
