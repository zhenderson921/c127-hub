-- Promise Serves often kept one person as several records (one per role or family).
-- The archive page shows records with the same name as one person when their emails
-- don't disagree. When they do, staff decide on the page, and the answer is kept here.

create table public.ps_same (
  a text not null,
  b text not null,
  same boolean not null,
  decided_by uuid default auth.uid(),
  decided_at timestamptz not null default now(),
  primary key (a, b),
  check (a < b)
);
alter table public.ps_same enable row level security;
create policy team_read on public.ps_same for select to authenticated using (public.is_team());
revoke all on public.ps_same from anon;

-- Records the given archive people as the same person (or as different people).
-- Joining also gives every one of them the hub person any of them is tied to.
create function public.ps_mark_same(ids text[], is_same boolean) returns void
language plpgsql security definer set search_path = public as $$
declare hub uuid;
begin
  if not public.is_team() then raise exception 'Only C127 staff can do this'; end if;
  if coalesce(array_length(ids, 1), 0) < 2 then return; end if;
  insert into ps_same (a, b, same)
  select x, y, is_same from unnest(ids) x, unnest(ids) y where x < y
  on conflict (a, b) do update set same = excluded.same, decided_by = auth.uid(), decided_at = now();
  if is_same then
    select min(person_id::text)::uuid into hub from ps_people where id = any(ids) and person_id is not null;
    if hub is not null then update ps_people set person_id = hub where id = any(ids) and person_id is null; end if;
  end if;
end $$;
revoke all on function public.ps_mark_same(text[], boolean) from public, anon;
grant execute on function public.ps_mark_same(text[], boolean) to authenticated;

-- Same name, at most one email between them: the same person. Share the hub link.
create or replace function public.ps_share_links() returns integer
language sql security definer set search_path = public as $$
  with g as (
    select lower(trim(coalesce(first_name, '')) || ' ' || trim(coalesce(last_name, ''))) as n
    from ps_people
    group by 1
    having count(*) between 2 and 5 and count(distinct lower(email)) <= 1 and count(distinct person_id) = 1
  ),
  hub as (
    select g.n, min(p.person_id::text)::uuid as person_id from g
    join ps_people p on lower(trim(coalesce(p.first_name, '')) || ' ' || trim(coalesce(p.last_name, ''))) = g.n
    where trim(g.n) <> '' group by 1
  ),
  done as (
    update ps_people p set person_id = hub.person_id from hub
    where p.person_id is null and lower(trim(coalesce(p.first_name, '')) || ' ' || trim(coalesce(p.last_name, ''))) = hub.n
    returning 1
  )
  select count(*)::integer from done
$$;
revoke all on function public.ps_share_links() from public, anon;

select public.ps_share_links();

-- Matching to the hub again also shares links within the same person.
create or replace function public.link_promise_serves() returns jsonb
language plpgsql security definer set search_path = public as $$
declare p integer; c integer; f integer; s integer;
begin
  if not public.is_team() then raise exception 'Only C127 staff can do this'; end if;
  update ps_people s set person_id = m.id
  from (
    select lower(trim(email)) as e, min(id::text)::uuid as id
    from people where coalesce(trim(email), '') <> ''
    group by lower(trim(email)) having count(*) = 1
  ) m
  where s.person_id is null and lower(trim(s.email)) = m.e;
  get diagnostics p = row_count;
  s := public.ps_share_links();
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
  return jsonb_build_object('people', p + s, 'churches', c, 'families', f);
end $$;

create or replace function public.remove_promise_serves() returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Only an admin can remove the Promise Serves archive'; end if;
  truncate ps_churches, ps_families, ps_people, ps_links, ps_teams, ps_team_members, ps_events, ps_event_teams, ps_event_people, ps_messages, ps_message_links, ps_children, ps_same;
end $$;
