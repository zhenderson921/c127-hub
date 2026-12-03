-- The "My Next Steps" form, in the hub (in place of the HubSpot form).
--
-- Guests are not signed in, so they never read or write a table directly.
-- They get two functions and nothing else:
--   * next_steps_form()        the choices and the church list (no Closed churches)
--   * submit_next_steps(jsonb) checks one answer and saves it
-- Saving runs the usual trigger, so follow-ups are made exactly as for
-- loaded or hand-added answers.

-- Which choices the form shows. The "already a family or serving" choice was
-- split in two on the HubSpot form, so it stays for old answers only.
alter table public.next_step_options add column on_form boolean not null default true;
update public.next_step_options set on_form = false where key = 'already_either';
comment on column public.next_step_options.on_form is 'Shown on the public My Next Steps form.';

-- The form's social handle question had nowhere to go.
alter table public.vce_responses add column if not exists social text;

create function public.next_steps_form() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'steps', coalesce((
      select jsonb_agg(jsonb_build_object('key', key, 'label', label) order by
        -- The order guests saw on the HubSpot form: doing things first, "already" and "not now" last.
        case track when 'Give' then 0 when 'Serve' then 1 when 'Start a FAM' then 2 when 'Foster' then 3
          when 'Pray' then 4 when 'Talk to someone' then 5 when 'Already involved' then 6 else 7 end, sort)
      from public.next_step_options where active and on_form
    ), '[]'::jsonb),
    'churches', coalesce((
      select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'campus', campus, 'town', town) order by name, campus)
      from public.churches where status <> 'Closed'
    ), '[]'::jsonb)
  );
$$;

-- One answer from the public form. Returns {ok, duplicate}.
-- Matches the guest to a person by email, or adds them. It never changes a
-- person who is already in the hub, since anyone can fill in the form.
create function public.submit_next_steps(a jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_email text := lower(btrim(coalesce(a->>'email', '')));
  v_first text := left(btrim(coalesce(a->>'first_name', '')), 80);
  v_last text := left(btrim(coalesce(a->>'last_name', '')), 80);
  v_phone text := left(btrim(coalesce(a->>'phone', '')), 40);
  v_church uuid;
  v_church_text text := nullif(left(btrim(coalesce(a->>'church_text', '')), 200), '');
  v_steps text[];
  v_describes text[];
  v_likely integer;
  v_person uuid;
  v_today date := (now() at time zone 'America/New_York')::date;
begin
  -- A field people cannot see. Bots fill it in; say thanks and keep nothing.
  if coalesce(a->>'website', '') <> '' then
    return jsonb_build_object('ok', true, 'duplicate', false);
  end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(v_email) > 200 then raise exception 'Please check your email address'; end if;
  if v_first = '' or v_last = '' then raise exception 'Please add your first and last name'; end if;
  if v_phone = '' or length(regexp_replace(v_phone, '\D', '', 'g')) < 7 then raise exception 'Please add a phone number'; end if;
  if btrim(coalesce(a->>'wall_words', '')) = '' or btrim(coalesce(a->>'feeling', '')) = '' then
    raise exception 'Please answer the questions about the wall and the closing video';
  end if;

  select coalesce(array_agg(o.key), '{}') into v_steps
  from public.next_step_options o
  where o.active and o.on_form and o.key in (select jsonb_array_elements_text(coalesce(a->'next_steps', '[]'::jsonb)));
  if cardinality(v_steps) = 0 then raise exception 'Please pick at least one next step'; end if;

  select coalesce(array_agg(left(btrim(d), 120)), '{}') into v_describes
  from (select jsonb_array_elements_text(coalesce(a->'describes', '[]'::jsonb)) d limit 10) x
  where btrim(d) <> '';
  if cardinality(v_describes) = 0 then raise exception 'Please pick what describes you'; end if;

  v_likely := case when a->>'likely_to_invite' ~ '^[1-5]$' then (a->>'likely_to_invite')::integer end;
  if v_likely is null then raise exception 'Please say how likely you are to share the Experience'; end if;

  -- Only an open church from the list counts; anything else is kept as typed.
  if coalesce(a->>'church_id', '') ~ '^[0-9a-fA-F-]{36}$' then
    select id into v_church from public.churches where id = (a->>'church_id')::uuid and status <> 'Closed';
  end if;
  if v_church is not null then v_church_text := null; end if;

  -- Pressing Submit twice, or answering again the same day, is one answer.
  if exists (
    select 1 from public.vce_responses
    where lower(email) = v_email and (submitted_at at time zone 'America/New_York')::date = v_today
  ) then
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;

  select id into v_person from public.people where lower(email) = v_email order by created_at limit 1;
  if v_person is null then
    insert into public.people (first_name, last_name, email, phone, home_church_id, home_church_text, source)
    values (v_first, v_last, v_email, v_phone, v_church, v_church_text, 'Experience form')
    returning id into v_person;
  end if;

  insert into public.vce_responses (
    person_id, first_name, last_name, email, phone, church_id, home_church_text,
    wall_words, feeling, heard_from, next_steps, describes, social, comments, likely_to_invite, source
  ) values (
    v_person, v_first, v_last, v_email, v_phone, v_church, v_church_text,
    left(btrim(a->>'wall_words'), 2000), left(btrim(a->>'feeling'), 4000),
    nullif(left(btrim(coalesce(a->>'heard_from', '')), 2000), ''), v_steps, v_describes,
    nullif(left(btrim(coalesce(a->>'social', '')), 200), ''),
    nullif(left(btrim(coalesce(a->>'comments', '')), 4000), ''), v_likely, 'Hub form'
  );
  return jsonb_build_object('ok', true, 'duplicate', false);
end $$;

revoke all on function public.next_steps_form() from public;
revoke all on function public.submit_next_steps(jsonb) from public;
grant execute on function public.next_steps_form() to anon, authenticated;
grant execute on function public.submit_next_steps(jsonb) to anon, authenticated;
