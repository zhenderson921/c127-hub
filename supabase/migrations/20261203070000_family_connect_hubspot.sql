-- The Get Connected form now follows C127's HubSpot family form (Betsey, 2026-12-03)
-- instead of the older c127.org/connect form: a role, a county, a date for when they
-- began, and the total number of people at home with a few questions about each person.
-- The table was empty when this ran.

alter table public.family_requests
  add column role text,
  add column county text,
  add column people_count int check (people_count between 0 and 20),
  add column household jsonb not null default '[]'::jsonb,
  alter column children_count drop not null,
  alter column children_text drop not null,
  alter column heard_from drop not null,
  alter column began type date using null;

create or replace function public.submit_family_connect(a jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_email text := lower(btrim(coalesce(a->>'email', '')));
  v_church uuid;
  v_church_text text := nullif(left(btrim(coalesce(a->>'church_text', '')), 200), '');
  v_birth date;
  v_began date;
  v_people int;
  v_today date := (now() at time zone 'America/New_York')::date;
  kinds text[];
  support text[];
  house jsonb;
  f text;
begin
  -- A field people cannot see. Bots fill it in; say thanks and keep nothing.
  if coalesce(a->>'website', '') <> '' then return jsonb_build_object('ok', true, 'duplicate', false); end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(v_email) > 200 then raise exception 'Please check your email address'; end if;
  foreach f in array array['first_name', 'last_name', 'role', 'phone', 'street', 'city', 'county', 'state', 'zip', 'profession'] loop
    if btrim(coalesce(a->>f, '')) = '' then raise exception 'Please fill in every required question'; end if;
  end loop;
  if length(regexp_replace(a->>'phone', '\D', '', 'g')) < 7 then raise exception 'Please check your phone number'; end if;
  if coalesce(a->>'birthdate', '') ~ '^\d{4}-\d{2}-\d{2}$' then v_birth := (a->>'birthdate')::date; end if;
  if coalesce(a->>'began', '') !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'Please add the date you began fostering or adopted'; end if;
  v_began := (a->>'began')::date;
  if coalesce(a->>'people_count', '') !~ '^\d{1,2}$' or (a->>'people_count')::int > 20 then raise exception 'Please pick the number of people at home'; end if;
  v_people := (a->>'people_count')::int;

  select coalesce(array_agg(left(btrim(x), 120)), '{}') into kinds
  from (select jsonb_array_elements_text(coalesce(a->'family_kinds', '[]'::jsonb)) x limit 10) s where btrim(x) <> '';
  if cardinality(kinds) = 0 then raise exception 'Please pick how you would classify your family'; end if;
  select coalesce(array_agg(left(btrim(x), 200)), '{}') into support
  from (select jsonb_array_elements_text(coalesce(a->'support', '[]'::jsonb)) x limit 12) s where btrim(x) <> '';

  -- One small object per person at home: each answer kept as short text.
  select coalesce(jsonb_agg(p order by n), '[]'::jsonb) into house from (
    select n, (select coalesce(jsonb_object_agg(left(k, 40), left(btrim(v), 200)), '{}'::jsonb)
               from jsonb_each_text(e) as kv(k, v) where btrim(v) <> '') p
    from jsonb_array_elements(case when jsonb_typeof(a->'household') = 'array' then a->'household' else '[]'::jsonb end) with ordinality as t(e, n)
    where jsonb_typeof(e) = 'object' and n <= 20
  ) s;

  if coalesce(a->>'church_id', '') ~ '^[0-9a-fA-F-]{36}$' then
    select id into v_church from public.churches where id = (a->>'church_id')::uuid and status <> 'Closed';
  end if;
  if v_church is not null then v_church_text := null; end if;

  -- Pressing Submit twice, or sending again the same day, is one answer.
  if exists (select 1 from public.family_requests where lower(email) = v_email and (created_at at time zone 'America/New_York')::date = v_today) then
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;

  insert into public.family_requests (
    first_name, last_name, role, email, phone, spouse_first_name, spouse_last_name, spouse_email, spouse_phone,
    street, unit, city, county, state, zip, birthdate, family_kinds, church_id, church_text, began, placements,
    people_count, household, heard_from, support, profession, spouse_profession, favorite_meal, prayer, other, handled_by
  ) values (
    left(btrim(a->>'first_name'), 80), left(btrim(a->>'last_name'), 80), nullif(left(btrim(coalesce(a->>'role', '')), 80), ''),
    v_email, left(btrim(a->>'phone'), 40),
    nullif(left(btrim(coalesce(a->>'spouse_first_name', '')), 80), ''), nullif(left(btrim(coalesce(a->>'spouse_last_name', '')), 80), ''),
    nullif(lower(left(btrim(coalesce(a->>'spouse_email', '')), 200)), ''), nullif(left(btrim(coalesce(a->>'spouse_phone', '')), 40), ''),
    left(btrim(a->>'street'), 200), nullif(left(btrim(coalesce(a->>'unit', '')), 80), ''), left(btrim(a->>'city'), 80),
    left(btrim(a->>'county'), 80), left(btrim(a->>'state'), 40), left(btrim(a->>'zip'), 12), v_birth, kinds, v_church, v_church_text,
    v_began, nullif(left(btrim(coalesce(a->>'placements', '')), 80), ''), v_people, house,
    nullif(left(btrim(coalesce(a->>'heard_from', '')), 1000), ''), support,
    left(btrim(a->>'profession'), 200), nullif(left(btrim(coalesce(a->>'spouse_profession', '')), 200), ''),
    nullif(left(btrim(coalesce(a->>'favorite_meal', '')), 200), ''), nullif(left(btrim(coalesce(a->>'prayer', '')), 2000), ''),
    nullif(left(btrim(coalesce(a->>'other', '')), 4000), ''), null
  );
  return jsonb_build_object('ok', true, 'duplicate', false);
end $$;

revoke all on function public.submit_family_connect(jsonb) from public;
grant execute on function public.submit_family_connect(jsonb) to anon, authenticated;
