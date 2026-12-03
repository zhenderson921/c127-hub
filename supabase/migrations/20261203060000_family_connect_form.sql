-- The family "Get Connected" form, rebuilt from c127.org/connect.
-- A family fills it in with no sign-in. Each answer waits on the Family requests page,
-- where staff add it to the hub as a new family or tie it to one already there,
-- so the family list (the source of truth) only changes when a person decides.

create table public.family_requests (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  first_name text not null,
  last_name text not null,
  email text not null,
  phone text not null,
  spouse_first_name text,
  spouse_last_name text,
  spouse_email text,
  spouse_phone text,
  street text not null,
  unit text,
  city text not null,
  state text not null,
  zip text not null,
  birthdate date,
  family_kinds text[] not null default '{}',
  church_id uuid references public.churches (id) on delete set null,
  church_text text,
  children_count text not null,
  children_text text not null,
  heard_from text not null,
  support text[] not null default '{}',
  profession text,
  spouse_profession text,
  began text,
  placements text,
  favorite_meal text,
  prayer text,
  other text,
  status text not null default 'New' check (status in ('New', 'Added', 'Linked', 'Not needed')),
  family_id uuid references public.families (id) on delete set null,
  handled_by uuid default auth.uid(),
  handled_at timestamptz
);
alter table public.family_requests enable row level security;
create policy team_all on public.family_requests for all to authenticated using (public.is_team()) with check (public.is_team());
revoke all on public.family_requests from anon;
create trigger zz_log_change after insert or update or delete on public.family_requests for each row execute function public.log_change();

-- The churches the form offers: every church that is not Closed.
create function public.family_connect_form() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'churches', coalesce((
      select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'campus', campus, 'town', town) order by name, campus)
      from public.churches where status <> 'Closed'
    ), '[]'::jsonb)
  );
$$;

create function public.submit_family_connect(a jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_email text := lower(btrim(coalesce(a->>'email', '')));
  v_church uuid;
  v_church_text text := nullif(left(btrim(coalesce(a->>'church_text', '')), 200), '');
  v_birth date;
  v_today date := (now() at time zone 'America/New_York')::date;
  kinds text[];
  support text[];
  f text;
begin
  -- A field people cannot see. Bots fill it in; say thanks and keep nothing.
  if coalesce(a->>'website', '') <> '' then return jsonb_build_object('ok', true, 'duplicate', false); end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(v_email) > 200 then raise exception 'Please check your email address'; end if;
  foreach f in array array['first_name', 'last_name', 'phone', 'street', 'city', 'state', 'zip', 'children_count', 'children_text', 'heard_from', 'profession', 'began'] loop
    if btrim(coalesce(a->>f, '')) = '' then raise exception 'Please fill in every required question'; end if;
  end loop;
  if length(regexp_replace(a->>'phone', '\D', '', 'g')) < 7 then raise exception 'Please check your phone number'; end if;
  if coalesce(a->>'birthdate', '') !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'Please add your birthdate'; end if;
  v_birth := (a->>'birthdate')::date;

  select coalesce(array_agg(left(btrim(x), 120)), '{}') into kinds
  from (select jsonb_array_elements_text(coalesce(a->'family_kinds', '[]'::jsonb)) x limit 10) s where btrim(x) <> '';
  if cardinality(kinds) = 0 then raise exception 'Please pick how you would classify your family'; end if;
  select coalesce(array_agg(left(btrim(x), 200)), '{}') into support
  from (select jsonb_array_elements_text(coalesce(a->'support', '[]'::jsonb)) x limit 12) s where btrim(x) <> '';
  if cardinality(support) = 0 then raise exception 'Please pick the kinds of support that would help'; end if;

  if coalesce(a->>'church_id', '') ~ '^[0-9a-fA-F-]{36}$' then
    select id into v_church from public.churches where id = (a->>'church_id')::uuid and status <> 'Closed';
  end if;
  if v_church is not null then v_church_text := null; end if;

  -- Pressing Submit twice, or sending again the same day, is one answer.
  if exists (select 1 from public.family_requests where lower(email) = v_email and (created_at at time zone 'America/New_York')::date = v_today) then
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;

  insert into public.family_requests (
    first_name, last_name, email, phone, spouse_first_name, spouse_last_name, spouse_email, spouse_phone,
    street, unit, city, state, zip, birthdate, family_kinds, church_id, church_text, children_count, children_text,
    heard_from, support, profession, spouse_profession, began, placements, favorite_meal, prayer, other, handled_by
  ) values (
    left(btrim(a->>'first_name'), 80), left(btrim(a->>'last_name'), 80), v_email, left(btrim(a->>'phone'), 40),
    nullif(left(btrim(coalesce(a->>'spouse_first_name', '')), 80), ''), nullif(left(btrim(coalesce(a->>'spouse_last_name', '')), 80), ''),
    nullif(lower(left(btrim(coalesce(a->>'spouse_email', '')), 200)), ''), nullif(left(btrim(coalesce(a->>'spouse_phone', '')), 40), ''),
    left(btrim(a->>'street'), 200), nullif(left(btrim(coalesce(a->>'unit', '')), 80), ''), left(btrim(a->>'city'), 80),
    left(btrim(a->>'state'), 40), left(btrim(a->>'zip'), 12), v_birth, kinds, v_church, v_church_text,
    left(btrim(a->>'children_count'), 40), left(btrim(a->>'children_text'), 2000), left(btrim(a->>'heard_from'), 1000), support,
    left(btrim(a->>'profession'), 200), nullif(left(btrim(coalesce(a->>'spouse_profession', '')), 200), ''),
    left(btrim(a->>'began'), 80), nullif(left(btrim(coalesce(a->>'placements', '')), 80), ''),
    nullif(left(btrim(coalesce(a->>'favorite_meal', '')), 200), ''), nullif(left(btrim(coalesce(a->>'prayer', '')), 2000), ''),
    nullif(left(btrim(coalesce(a->>'other', '')), 4000), ''), null
  );
  return jsonb_build_object('ok', true, 'duplicate', false);
end $$;

revoke all on function public.family_connect_form() from public;
revoke all on function public.submit_family_connect(jsonb) from public;
grant execute on function public.family_connect_form() to anon, authenticated;
grant execute on function public.submit_family_connect(jsonb) to anon, authenticated;
