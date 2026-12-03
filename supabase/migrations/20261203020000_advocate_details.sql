-- The rest of the "Current Advocates" tab: the event checkboxes, the MLS
-- columns, and the monthly contact columns (January to November), which
-- become entries in the contact log.
--
-- Loaded by scripts/preload.mjs through import_advocate_details(). It only
-- fills what is empty and adds contacts it has not added before, so it can be
-- run again on a newer copy of the spreadsheet.

-- Events a person has been to, as the spreadsheet names them. A plain list
-- until the hub has events with attendance.
alter table public.people add column events text[] not null default '{}';

alter table public.advocate_onboarding
  add column mls_call boolean not null default false,
  add column mls_prayer boolean not null default false,
  add column clinic_note text;
comment on column public.advocate_onboarding.mls_call is 'The spreadsheet''s "MLS (Call)" checkbox. Meaning to confirm with C127.';
comment on column public.advocate_onboarding.mls_prayer is 'The spreadsheet''s "MLS (Prayer)" checkbox. Meaning to confirm with C127.';
comment on column public.advocate_onboarding.clinic_note is 'When the clinic was completed, as written, when it is not a single day ("November 2024").';

-- So a contact loaded from a spreadsheet is never loaded twice.
alter table public.interactions add column import_key text unique;

-- One element per advocate:
--   { person_id, owner_id, events[], birthday, shirt_size,
--     onboarding: { mls_call, mls_prayer, myfam_training_on, next_contact_on, clinic_completed_on,
--                   clinic_note, pre_clinic_call_on, post_clinic_call_on, fam_basics_completed_on },
--     contacts: [ { key, at, method, reached, summary, staff_id } ] }
create function public.import_advocate_details(rows jsonb) returns jsonb
language plpgsql security invoker set search_path = public as $$
declare
  r jsonb;
  o jsonb;
  c jsonb;
  pid uuid;
  people_n integer := 0;
  onboarding_n integer := 0;
  contacts_n integer := 0;
  n integer;
begin
  if not public.is_team() then
    raise exception 'Only C127 staff can load records';
  end if;
  for r in select * from jsonb_array_elements(rows) loop
    pid := (r->>'person_id')::uuid;
    update public.people p set
      owner_id = coalesce(p.owner_id, nullif(r->>'owner_id', '')::uuid),
      birthday = coalesce(p.birthday, nullif(r->>'birthday', '')::date),
      shirt_size = coalesce(p.shirt_size, nullif(r->>'shirt_size', '')),
      events = (select coalesce(array_agg(distinct e order by e), '{}') from unnest(p.events || coalesce((select array_agg(x) from jsonb_array_elements_text(r->'events') x), '{}')) e)
    where p.id = pid;
    get diagnostics n = row_count;
    people_n := people_n + n;

    o := r->'onboarding';
    if o is not null then
      update public.advocate_onboarding a set
        mls_call = a.mls_call or coalesce((o->>'mls_call')::boolean, false),
        mls_prayer = a.mls_prayer or coalesce((o->>'mls_prayer')::boolean, false),
        myfam_training_on = coalesce(a.myfam_training_on, nullif(o->>'myfam_training_on', '')::date),
        next_contact_on = coalesce(a.next_contact_on, nullif(o->>'next_contact_on', '')::date),
        clinic_completed_on = coalesce(a.clinic_completed_on, nullif(o->>'clinic_completed_on', '')::date),
        clinic_note = coalesce(a.clinic_note, nullif(o->>'clinic_note', '')),
        pre_clinic_call_on = coalesce(a.pre_clinic_call_on, nullif(o->>'pre_clinic_call_on', '')::date),
        post_clinic_call_on = coalesce(a.post_clinic_call_on, nullif(o->>'post_clinic_call_on', '')::date),
        fam_basics_completed_on = coalesce(a.fam_basics_completed_on, nullif(o->>'fam_basics_completed_on', '')::date)
      where a.person_id = pid;
      get diagnostics n = row_count;
      onboarding_n := onboarding_n + n;
    end if;

    for c in select * from jsonb_array_elements(coalesce(r->'contacts', '[]'::jsonb)) loop
      insert into public.interactions (at, method, reached, summary, person_id, staff_id, source, import_key, logged_by)
      values ((c->>'at')::timestamptz, c->>'method', coalesce((c->>'reached')::boolean, true), c->>'summary', pid,
              nullif(c->>'staff_id', '')::uuid, 'Spreadsheet', c->>'key', null)
      on conflict (import_key) do nothing;
      get diagnostics n = row_count;
      contacts_n := contacts_n + n;
    end loop;
  end loop;
  return jsonb_build_object('people', people_n, 'advocate_onboarding', onboarding_n, 'interactions', contacts_n);
end $$;

revoke all on function public.import_advocate_details(jsonb) from public, anon;
grant execute on function public.import_advocate_details(jsonb) to authenticated;
