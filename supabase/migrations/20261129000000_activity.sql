-- Activity: which pages and buttons of the Live tool get used, by whom and
-- when. It exists so the person building the hub can see what the team leans
-- on and where they get stuck. Only that person can read it.
--
-- It records the page, the name of a button or filter, and error messages.
-- It never records what someone typed, and never a family's or child's
-- details: a record is identified by its id only.

create table public.activity (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  user_id uuid references auth.users (id) on delete set null,
  -- Kept as text too, so the line still says who it was after a sign-in is removed.
  user_name text,
  -- One per time the tool is opened in a browser tab.
  session text,
  kind text not null check (kind in ('visit', 'page', 'click', 'search', 'change', 'error')),
  page text,
  record_id text,
  label text,
  detail text,
  screen text
);
create index activity_at_idx on public.activity (at desc);
create index activity_user_idx on public.activity (user_id, at desc);

-- Who did it is set here, from the sign-in, so it cannot be sent in as someone else.
create function public.stamp_activity() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.user_id := auth.uid();
  select coalesce(full_name, email) into new.user_name from public.profiles where id = auth.uid();
  new.label := left(new.label, 80);
  new.detail := left(new.detail, 300);
  if new.at > now() + interval '5 minutes' or new.at < now() - interval '1 day' then
    new.at := now();
  end if;
  return new;
end $$;
create trigger stamp_activity before insert on public.activity
  for each row execute function public.stamp_activity();
revoke all on function public.stamp_activity() from public, anon, authenticated;

alter table public.activity enable row level security;
-- Anyone on the team writes their own activity. Only the builder reads or clears it.
create policy team_write on public.activity for insert to authenticated with check (public.is_team());
create policy builder_read on public.activity for select to authenticated using (public.is_builder());
create policy builder_delete on public.activity for delete to authenticated using (public.is_builder());

revoke all on all tables in schema public from anon;
