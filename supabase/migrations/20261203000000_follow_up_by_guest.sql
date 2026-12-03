-- Experience follow-up, second version (2026-12-02 call with Betsey).
--
-- * A guest gets one email that covers everything they ticked, sent by the
--   owner of their most important next step, with one other owner copied.
-- * The serve and lead steps go to the church's FAM coach only when the
--   church has a FAM; otherwise to a named fallback (C127 uses Amy).
-- * "Pray", "already involved" and "not the right season" only make a
--   follow-up when the guest ticked nothing else. Otherwise the email covers
--   them (a P.S. for prayer) and "already involved" is ignored.
-- * Settings the emails need (foster class dates, links) live in
--   hub_settings, and each church can hold its MyFAM training link.
-- * A follow-up can carry a reminder date.

-- Settings the follow-up emails read. Plain key and value, edited in the app.
create table public.hub_settings (
  key text primary key,
  value text not null default '',
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null default auth.uid()
);
alter table public.hub_settings enable row level security;
create policy team_all on public.hub_settings for all to authenticated using (public.is_team()) with check (public.is_team());
create trigger zz_log_change after insert or update or delete on public.hub_settings for each row execute function public.log_change();

insert into public.hub_settings (key, value) values
  ('foster_dates', ''),
  ('foster_info_url', ''),
  ('foster_cc_email', ''),
  ('foster_adopt_url', 'https://www.c127.org/fosteradopt'),
  ('give_url', 'https://c127.org/give'),
  ('experience_url', 'https://www.c127.org/experience'),
  ('prayer_points_url', ''),
  ('talk_url', ''),
  ('myfam_c127_url', ''),
  ('catch_up_before', ''),
  ('catch_up_count', '500');

-- Each church's own link for volunteers to start MyFAM training.
alter table public.churches add column myfam_url text;

-- How each next step is routed now.
alter table public.next_step_options
  add column fallback_owner_id uuid references public.coaches (id) on delete set null,
  add column only_alone boolean not null default false;

comment on column public.next_step_options.fallback_owner_id is
  'For "Church coach" steps: who follows up when the guest''s church has no FAM, or they gave no church.';
comment on column public.next_step_options.only_alone is
  'Make a follow-up for this choice only when the guest ticked nothing else that makes one.';
comment on column public.next_step_options.sort is
  'Priority. The lowest number is the guest''s most important step, and its owner sends the email.';

-- Priority from the call: fostering, then FAM, then a call, then giving.
update public.next_step_options set sort = case key
  when 'foster' then 10 when 'start_fam' then 20 when 'meal' then 30 when 'connect_weekly' then 40
  when 'not_sure' then 50 when 'give' then 60 when 'pray' then 70 when 'already_family' then 80
  when 'already_career' then 90 when 'already_fam' then 100 when 'already_either' then 110 when 'not_now' then 120 else sort end;
update public.next_step_options set only_alone = true where key in ('pray', 'already_fam', 'already_family', 'already_either', 'already_career', 'not_now');
-- These go to one named person (with nobody named, still the Belong queue).
update public.next_step_options set route = 'Named owner'
where key in ('pray', 'already_fam', 'already_family', 'already_either', 'already_career', 'not_now');
update public.next_step_options set action = 'Thank-you email' where key = 'not_now';
update public.next_step_options set action = 'Thank-you email' where key = 'pray';
update public.next_step_options set label = 'I''d like to donate to Commission 127' where key = 'give';

-- A follow-up can come back to its owner on a chosen day.
alter table public.tasks add column remind_on date;

-- Who follows up on one guest's answer. Used by the trigger, and by
-- reroute_follow_ups() to apply new rules to follow-ups nobody has started.
create function public.make_follow_ups(r public.vce_responses) returns integer
language plpgsql security invoker set search_path = public as $$
declare
  o record;
  to_coach uuid;
  to_queue text;
  church_coach uuid;
  church_has_fam boolean := false;
  guest text := nullif(btrim(concat_ws(' ', r.first_name, r.last_name)), '');
  has_main boolean;
  made integer := 0;
begin
  select coach_id, status in ('Engaged', 'Equipped') into church_coach, church_has_fam from public.churches where id = r.church_id;
  church_has_fam := coalesce(church_has_fam, false);
  has_main := exists (
    select 1 from public.next_step_options
    where key = any (r.next_steps) and active and route <> 'None' and not only_alone
  );
  for o in
    select * from (
      select distinct on (track) key, track, action, route, owner_id, fallback_owner_id, only_alone, sort
      from public.next_step_options
      where key = any (r.next_steps) and active and route <> 'None' and (only_alone = false or not has_main)
      order by track, sort
    ) x
    order by sort
  loop
    -- Of the steps that only count alone, the guest gets one follow-up.
    if o.only_alone and made > 0 then
      continue;
    end if;
    to_coach := null;
    to_queue := null;
    if o.route = 'Church coach' then
      if church_has_fam and church_coach is not null then
        to_coach := church_coach;
      elsif o.fallback_owner_id is not null then
        to_coach := o.fallback_owner_id;
      else
        to_queue := 'FAM';
      end if;
    elsif o.route = 'Named owner' and o.owner_id is not null then
      to_coach := o.owner_id;
    elsif o.route = 'Named owner' then
      to_queue := case o.track when 'Give' then 'Development' when 'Foster' then 'Family Care' else 'Belong' end;
    else
      to_queue := 'Belong';
    end if;
    insert into public.tasks (coach_id, queue, title, about, due_on, kind, person_id, church_id, response_id, next_step_key)
    values (to_coach, to_queue, coalesce(o.action, o.track), guest, r.submitted_at::date + 2, 'Experience follow-up', r.person_id, r.church_id, r.id, o.key);
    made := made + 1;
  end loop;
  return made;
end $$;

create or replace function public.route_vce_response() returns trigger
language plpgsql security invoker set search_path = public as $$
begin
  if not new.needs_follow_up or nullif(current_setting('c127.undoing', true), '') is not null then
    return new;
  end if;
  perform public.make_follow_ups(new);
  return new;
end $$;

-- Apply the current rules again to guests whose follow-ups nobody has touched:
-- every follow-up still "To do", and nothing logged with the guest since they
-- answered. Their follow-ups are removed and made again. Admins only. It is
-- one batch in the history, so it can be put back.
create function public.reroute_follow_ups() returns jsonb
language plpgsql security invoker set search_path = public as $$
declare
  r public.vce_responses;
  guests integer := 0;
  made integer := 0;
  removed integer;
  removed_all integer := 0;
begin
  if not public.is_admin() then
    raise exception 'Only an admin can apply the rules again';
  end if;
  for r in
    select v.* from public.vce_responses v
    where v.needs_follow_up
      and exists (select 1 from public.tasks t where t.response_id = v.id)
      and not exists (select 1 from public.tasks t where t.response_id = v.id and (t.stage <> 'To do' or t.remind_on is not null))
      and not exists (
        select 1 from public.interactions i
        where v.person_id is not null and i.person_id = v.person_id and i.at >= v.submitted_at
      )
  loop
    delete from public.tasks where response_id = r.id;
    get diagnostics removed = row_count;
    removed_all := removed_all + removed;
    made := made + public.make_follow_ups(r);
    guests := guests + 1;
  end loop;
  return jsonb_build_object('guests', guests, 'removed', removed_all, 'made', made);
end $$;

revoke all on function public.make_follow_ups(public.vce_responses) from public, anon;
revoke all on function public.reroute_follow_ups() from public, anon;
grant execute on function public.make_follow_ups(public.vce_responses) to authenticated;
grant execute on function public.reroute_follow_ups() to authenticated;
