# C127 Hub: handoff notes

This file carries the context from the session that built this project. Read it
before changing anything. Last updated 2026-12-05.

## What this is

A hub for Commission 127 (C127), an Orlando-area nonprofit that helps churches
launch and lead Family Advocacy Ministries (FAMs) for foster, adoptive and
kinship families. Zane Henderson is building it with C127's leaders, Betsey and
Rechaud Bell, as "Option 2" of a two-option systems proposal.

The problem it answers, from the first meeting (2026-11-10):

- Five tools that don't talk: HubSpot (paid since March 2026, only used for
  newsletters), MyFam (Promise686's church/volunteer app), Aplos (gifts and
  accounting), team spreadsheets (the real source of truth), HubSpot forms.
- About 702 families, 70+ churches, coaches each assigned a set of churches.
- MyFam only holds families already connected to a church, so C127 lost its
  "closest church for an unconnected family" matching.
- About 300 people a month walk through the "Experience". The first follow-up
  email goes out and the rest do not. Follow-up should come from the coach of
  the guest's church, and differ by whether that church has a FAM.
- A state grant may require monthly reporting by county.

Option 2 as agreed: one hub that replaces both HubSpot and MyFam. Aplos stays
for accounting; the hub would read gifts from it.

## What the 2026-11-18 meeting changed

Betsey, Rechaud and Judy Victory met with Zane. The hub is now built in three
steps, from C127's own "Source of Truth" document:

- **1.0:** families and churches with staff follow-up, and Experience (VCE)
  follow-up. Care Communities need only status, launch date and close date.
- **2.0:** Aplos and all contacts (volunteers, donors), Experience booking in
  the hub in place of Eventbrite.
- **3.0:** the MyFam replacement: volunteers, care requests, church side.

Other decisions:

- Start from the family spreadsheet, not Promise Serves. Two earlier migrations
  went badly, so Promise Serves is a historical archive only.
- The team is mid-cleanup on the family spreadsheet. Build the structure now
  and load the clean data in a few weeks.
- HubSpot stays for email sends until about February 2027.
- Experience follow-up: church-related answers go to that church's coach; the
  rest go to one shared queue (the "Belong" inbox). Copy-and-paste drafts
  first, automation later.
- Leadership learns the tool before the team does. Staff have low tolerance
  for another rough launch. Target: family care logs December contacts here.
- Rechaud works with Zane on the Experience flow; Judy on churches and families.

## Two views

The app has two views, switched from the top of the sidebar:

- **Prototype** (`/`, `app/(hub)/*`): every screen from the first demo, on
  invented sample data from `lib/seed.ts`, kept in the browser. It never reads
  or writes the database, even for someone signed in. Leave it as it was sent
  to C127 unless Zane asks for a change.
- **Live tool** (`/live`, `app/live/*`): the screens being built piece by piece
  on C127's real records in Supabase. It needs a personal sign-in; the
  prototype password does not open it. Today it has Families and Churches.

Someone with a personal sign-in always lands in the Live tool: `middleware.ts`
sends them there from the front page and the sign-in page. They see the
Prototype only after choosing it in the sidebar, which sets a one-hour
`c127_view` cookie. Without this, a person signed in from before the Live tool
existed opened the site and saw the old screens.

New real-data work goes in the Live tool: add a screen under `app/live`, add it
to the nav in `components/LiveShell.tsx`, and keep its types and saves in
`lib/live/*`. Do not share types with the Prototype.

## Rules that matter

- **Never commit real C127 data.** No family, child, volunteer or donor records
  in this repo, in sample data, in tests or in screenshots. Real records enter
  through the Live tool and live only in Supabase. C127's source files are in
  `../C127 Historic Docs`, next to this repo and outside it. Read them for
  structure (columns, counts, category values), not for individual records.
- **All sample data is invented.** `lib/seed.ts` generates it from a fixed seed.
  Only the scale mirrors C127. Keep it that way.
- **Keep this repo private.** The demo password fallback is in `lib/auth.ts`.
- **Generous Giving (GG) is a separate organization** Zane also works with.
  Nothing here should touch GG's Supabase, HubSpot or reporting data.
- Build original screens. MyFam was studied only from its public pages for
  feature names; none of its code or design is copied.

## Where everything lives

| Thing | Where |
| --- | --- |
| Code | github.com/zhenderson921/c127-hub, branch `main` |
| Live site | https://c127-hub.vercel.app (Vercel redeploys on every push to `main`) |
| Database | Supabase organization "C127", project "C127-Hub", ref `wczlyobrtoywztqvqldd`, region us-east-1 |
| Two-option page | https://claude.ai/artifact/Tuu9gXQCx1iXUZTjn42Q52 |
| Slide deck (8 slides) | https://claude.ai/artifact/UktKHkrxRL4N8LRinvAtrw |

Vercel environment variables: `MAPBOX_TOKEN` (set), optional `SITE_PASSWORD`.
The Supabase URL and publishable key are public values with fallbacks in
`next.config.mjs`. The service role key and database password are not in the
repo and should never be.

## Stack and layout

Next.js 15 (App Router), React 19, TypeScript, Tailwind 3, Supabase
(`@supabase/supabase-js`, `@supabase/ssr`), Mapbox GL.

- `app/login` – sign-in page (personal sign-in and prototype password)
- `app/(hub)/*` – the Prototype's screens: dashboard, my-work, families,
  churches, volunteers, map, experience, care, giving, reports, import, church,
  serve, request-help
- `app/next-steps` – the public "My Next Steps" form (no sign-in; see below)
- `app/live/*` – the Live tool's screens: today (each person's start page,
  where `/live` lands), map, people, families, churches, review
  (Data check), experience (Experience follow-up), account (change password),
  users (admins only), history (admins can put changes back), feedback (the
  builder only). Each of people, families and
  churches is a list plus a full page per record (`[id]/page.tsx`). Every
  person, family and church named on any page is a link to its page
  (`components/live/links.tsx`). Moving between them uses the browser's own
  back and forward buttons; Zane asked for in-app arrows to be removed. On a
  phone the top bar has a Back button instead, because the home-screen app
  has no browser buttons (see "Phones and the home-screen app"). Lists
  keep their search and filters across navigation (`lib/live/sticky.ts`).
- `components/ShellFrame.tsx` – the frame both views share, with the view
  switch; `Shell.tsx` is the Prototype's nav, `LiveShell.tsx` the Live tool's
- `components/live/ContactLog.tsx` – the contact log used on live screens
- `lib/live/types.ts`, `db.ts`, `store.tsx` – the Live tool's types, row
  mapping and actions. Each action saves first and changes the screen only
  when the save worked.
- `components/MatchMap.tsx` – Mapbox map with a drawn SVG fallback
- `lib/store.tsx` – the Prototype's state and actions. Its database-saving code
  is no longer reached and can be removed.
- `lib/db.ts` – the first schema's row mapping, plus `all()` and `loadProfile()`
  which the Live tool uses
- `lib/seed.ts` – invented sample data; `lib/match.ts` – closest-church logic;
  `lib/routing.ts` – who a guest's follow-up comes from and what it says;
  `lib/team.ts` – Care Community teams and background-check rules
- `scripts/preload.mjs` – the one-time load of C127's spreadsheets (see
  "Loading the spreadsheets")
- `middleware.ts` – lets a request through for a Supabase session, or the
  prototype cookie for anything outside `/live`
- `supabase/migrations/*` – schema and row level security, already applied

Brand: teal `#00A499`, charcoal `#262626`, Bebas Neue for display and Figtree
for body (C127's site uses Proxima Nova, which is not free). The white logo is
`public/brand/c127-logo-white.png`.


## Database and roles

First schema (`20261113*`): `coaches`, `churches`, `profiles`, `families`,
`volunteers`, `needs`, `guests`, `tasks`, `gifts`, `activity_log`, and the view
`volunteer_hours`.

1.0 model (`20261118000000_model_1_0.sql`, applied 2026-11-18). It only adds to
the first schema:

- `people` – one row per adult, whatever they are to C127. `person_roles` are
  the tags (advocate, pastor, donor and so on), optionally tied to a church.
  `advocate_onboarding` holds the clinic and training dates.
- `families` gained home church and serving church as separate columns
  (`church_id` is the serving church), `family_status` and `care_status` as
  separate columns, `home_types` as a list, and a street address.
  `family_members` links adults to a family; `children` holds first name and
  year of birth, and the age band is worked out.
- `care_communities` – status, launch date and close date, kept as history.
- `interactions` – the one contact log, about a family, person or church.
  `reached` tells a real conversation from an attempt.
- `churches` gained the nine real statuses (`status`), campus, address, FAM
  activities, agreement date, next step and next contact. `church_aliases`
  holds other spellings of a church name.
- `visits`, `vce_responses`, `next_step_options` – the Center visitor log, the
  Next Steps form answers, and C127's follow-up flow chart as editable rows.
  `tasks` gained links and a shared `queue` so it can be the follow-up list.
  No screen uses these yet.
- `coaches` is really "C127 staff". It keeps its name for now.

The old columns the model replaces are listed at the bottom of the migration.
They are still there for now and nothing in the Live tool reads them.

`profiles.role` decides access, enforced by row level security:

- `staff` and `coach` see and change everything.
- `advocate` sees only their own church, its families, volunteers, needs and
  Care Communities. Nothing in `people`, `children` or `interactions`. The Live
  tool shows advocates an "almost there" message for now.
- Signed in with no profile row: sees nothing.
- Not signed in: nothing.

To give someone access: an admin adds them on the Users page (`/live/users`),
typing a starter password that the person then replaces under "Change
password". The page creates the sign-in with Supabase's ordinary sign-up, so
it stops working if sign-ups are switched off in Supabase; in that case add
the person in the dashboard and then on the Users page, which gives access to
a sign-in that already exists. `profiles.is_admin` marks an admin, and only
admins can change `profiles` (`admin_grant_access()`, migration
`20261118030000_admins.sql`). An advocate still needs a `profiles` row
inserted by hand with their `church_id`. Zane is the first admin. There is no
password reset in the app: use the Supabase dashboard.

The database holds C127's real records since the preload on 2026-11-18: 247
churches, 703 families, 1,413 people, 2,113 children, 253 Care Communities.

## Loading the spreadsheets, and the Data check page

There is no import screen, by Zane's choice. The spreadsheets are loaded once
by a script, and once more when the cleaned family data arrives. Everything is
loaded straight away, including the uncertain parts, and C127 staff confirm
those afterwards on the Live tool's Data check page (`/live/review`).

```bash
node scripts/preload.mjs          # dry run: counts only, writes nothing to the hub
node scripts/preload.mjs --load   # asks for a C127 Hub sign-in, then loads
```

The script:

- Reads `../C127 Historic Docs`: the "Churches" and "Current Advocates" tabs
  of the Church Spreadsheet and "Main Information" of the Family Spreadsheet.
  With `--only experience` (also part of a full run) it reads the "VISITS" tab
  of `CCC_Visitors*.xlsx`, "Form Responses 1" of the Google form's
  `My Next Steps*(Responses).xlsx`, and, when it is there, the HubSpot form's
  export `My Next Steps*All Submissions.xlsx` (September 2026 onward). The same
  email answering twice on one day is loaded once.
  Rows that only hold a place in a headcount are skipped. A visitor gets a
  person record only when there is an email; otherwise the name stays on the
  visit. An answer the sheet marks "Email Sent" comes in with no follow-up.
- Loads through `public.import_records()` in one transaction: if any row is
  refused, nothing is written. Only staff and coaches can call it.
- Matches a typed church name to the church list when it is exact, a saved
  alias, or differs only by "the", "of", "church" or place shorthand (Orl, WP,
  WG, LM). Any other name is **kept as typed**: `families.home_church_text`,
  `families.serving_church_text`, and `people.home_church_text` for an
  advocate, whose role and onboarding row then have no church yet.
- Skips churches, people and families already in the hub. It never updates or
  removes anything, so loading the cleaned spreadsheet later needs a decision
  first: wipe and reload, or teach the script to update.
- Brings children in as counts by type, with the spreadsheet's age band in
  their notes, since the spreadsheet has no names or birth years. The letter
  codes (`PA`, `EF`, `MHB` and so on) are read as band then type, with A =
  adopted, B = biological, F = foster, K = kinship, U = unknown. Confirm with
  C127.
- Does not load the monthly contact columns, event checkboxes, survey answers,
  or any other tab.
- Prints counts and category values only, never a person's details.

The Data check page works from what is in the database, so it stays right as
people fix things. Its tabs:

- **Church names** – each typed name, tagged "Likely the same", "Possibly the
  same" or "No close match" (`lib/live/match.ts`). "Same church" calls
  `match_church_name()`, which fixes every family and advocate using the name
  and saves it in `church_aliases`. "Add as new" adds the name as a Potential
  Prospect church first. "Leave as typed" stops asking.
- **Same person?** – people with the same first and last name. "Join them"
  calls `merge_people()`, which keeps everything from both records.
- **Same family?** and **Same church?** – shown side by side; they can only be
  marked as different. Joining two families or churches is not built.
- **Missing details** – families with no home type, adults, address, county or
  children, each linking to the family.

"Leave as typed" and "different" answers are rows in `review_dismissals`.

## Experience follow-up

Reworked 2026-12-03 after the 2026-12-02 call with Betsey (migration
`20261203000000_follow_up_by_guest.sql`). The roadmap with Zane's decisions
and notes is the artifact https://claude.ai/artifact/SJRfBcUuTxLEfq9WtrnzJQ
(its `items` collection holds Build/Later/Skip and notes per item).

- **One card per guest.** The database still keeps one `tasks` row per kind
  of next step, each with its own owner and stage; `lib/live/guests.ts`
  groups them by answer. Dragging a guest's card moves all their follow-ups
  in view. "Not needed" shows as **Closed**.
- **One email per guest** (`lib/live/followup.ts`, `buildEmail`), custom to
  the mix they ticked, from C127's template doc. Order: fostering, FAM
  (lead, serve), a call, giving. "Already involved" is ignored next to
  anything else; prayer becomes a P.S. Whole-email versions for giving only,
  prayer only, a foster family, a child welfare career, "not the right
  season". Links are words, never written-out addresses: "Open in Gmail"
  fills To, CC and subject and copies the formatted message to paste.
- **Sender and copy** (`planFor`): the owner of the highest step sends; the
  next distinct owner is copied (staff emails are on the Settings tab). The
  giving owner follows up separately unless they are the sender.
- **Routing** (`make_follow_ups()`): "Church coach" steps go to the coach
  only when the church is Engaged or Equipped, else to the step's fallback
  person (`fallback_owner_id`), else the FAM queue. `only_alone` steps
  (pray, already involved, not the right season) make one follow-up only
  when nothing else was ticked. `reroute_follow_ups()` (admins, Settings
  tab) remakes untouched follow-ups under the current rules.
- **Workflow** tab (2026-12-03, promised to Betsey): who gets each follow-up (the routing rows), reroute, "Hand over follow-ups" (moves open follow-ups from one person or queue to another, optionally one kind only) and open counts by owner. A single follow-up's owner is changed on the guest card.
- **Settings** (`hub_settings`): foster info session dates and Foster Parent
  Training dates (`foster_training_dates`; without a sign-up link the email asks
  guests to reply with the date they want, as C127's flyer does), links, the
  catch-up cutoff date and count. `churches.myfam_url` holds each church's
  MyFAM training link. Names of owners are set in the app, not the repo.
- Reminders (`tasks.remind_on`), a catch-up/recent split, AND/OR/only
  next-step filters, counts of what was ticked, a warning when someone was
  already contacted since answering, "Log it and open the next guest", and
  an Emails tab that previews any combination.

Before that rework, `/live/experience` had three tabs.

- **Follow-ups** – the work queue, as a sortable table or a board by stage
  (To do, Reached out, Responded, Step taken; Not needed is left off the
  board). Opening one shows the guest, what they said, and an email and text
  to copy, written per kind of next step in `lib/live/followup.ts`. Nothing is
  sent by the hub. "Log it and move this on" writes to the guest's contact log
  and moves the stage.
- **Guests' answers** – every "My Next Steps" answer, and a form to add one by
  hand.
- **Who follows up** – `next_step_options` as settings: what to do, where it
  goes, and a named owner. Staff can be added here so a follow-up can be given
  to them; that does not give them a sign-in.

Sending is still done by the person, not the hub. A follow-up has "Open in
Gmail", "Open in my mail app" and "Open in Messages" buttons that carry the
wording into their own email or phone. When they log it, the subject and
message are saved on the contact log entry (`interactions.subject`, `body`).

**The send-from-the-hub preview is not real.** `components/live/SendPreview.tsx`
and the "Email from the hub" panel on the account page show how connecting
Gmail and sending would work. They send nothing, save nothing and connect to
nothing; "connected" is a flag in that browser's own storage. Every surface
is marked Preview. Rechaud Bell is C127's Google Workspace admin and DNS
contact for the real build, which is laid out in
`../communications-breakdown.md`: an Internal Google app in C127's Workspace,
sending as each person through Gmail, and reading replies only on
conversations the hub started. Zane also wants a way to add a Gmail
conversation to the hub with one click later: a Gmail label first, possibly a
Gmail add-on after. The idea is kept, not started (2026-11-20). The model
Zane liked is the Realcore Outlook plug-in: a side panel beside an open email
that recognises the sender, shows their record and what they are tied to,
saves the email as a note with a follow-up date, and adds an unknown sender
as a new person. For C127 that is a Gmail add-on installed once by the
Workspace admin; it needs the same Google setup as sending.

Follow-ups are made by the database, not the app: a trigger on
`vce_responses` (`route_vce_response()`) makes one `tasks` row per kind of
next step ticked. "Church coach" goes to the coach of the guest's church, or
the FAM queue when there is no matched church or coach. "Named owner" goes to
the option's owner, or to Development (giving), Family Care (fostering) or
Belong. "Shared queue" is Belong. Matching a guest's typed church on the Data
check page moves an open FAM-queue follow-up to that church's coach.
`tasks.stage` drives the pipeline and keeps `tasks.done` in step.

New answers only arrive by the load or by hand. The form C127 uses today is in
HubSpot (since mid-October 2026); a public form that writes straight to the
hub is the next piece, and would need its own access rule for signed-out
visitors.

Every list has a Dates button (`components/live/DateFilter.tsx`) that filters
on its dates, such as last connected, next contact, added to the hub, FAM
start date or when a guest answered. "Not in the last 30 days" includes never.

Every table in the Live tool sorts by clicking a heading
(`components/live/sort.tsx`), and anything that moves through stages can be
shown as a board (`components/live/Board.tsx`): churches by status, follow-ups
by stage. Dragging a card changes the status or stage.

## Feedback

A floating Feedback button sits in the bottom corner of every Live tool page
(`components/live/FeedbackButton.tsx`). On a phone it is the speech-bubble
icon in the top bar and "Send feedback" under More, and the form opens as a
sheet. Anyone on the team can send an idea, a
problem or a question; it is saved with who sent it, the page they were on and
what it was showing, and their screen size. `/live/feedback` lists it all with
a status (New, In progress, Done, Not doing) and a private note, and the
sidebar shows how many are still outstanding. Only the builder sees that page
and that number: `profiles.is_builder`, set for Zane, and the `feedback`
table's access rules send the rows to nobody else. The sender never sees the
note or the status.

## Usage

Added 2026-11-29 at Zane's request, for three things: seeing who uses the
tool, auditing, and having Claude read it to suggest fixes and features.
`lib/live/track.ts` listens across the Live tool and writes to the `activity`
table: each page opened, buttons clicked, which search box or filter was used,
and errors (failed saves and page crashes). It must never hold anything a
person typed or a family's or child's details: a search is "searched", a
filter is its label without the value, an inside link is where it goes without
its text, numbers become `#`, and anything inside `data-private` is skipped.
Mark any new button or list that shows a record's name with `data-private`.
Who did it is stamped by the database from the sign-in. Only the builder can
read the table; `/live/usage` shows it by person, page, button and error. The
team is told on the "Your account" page. To review usage, read `activity`
(totals and labels, not people) alongside `change_log` and `feedback`.

The Data check page's church names each list the records that use the name,
as links (Judy's feedback, 2026-11-22).

## History and backups

**History** (`/live/history`, linked for admins). Every insert, update and
delete on the Live tool's tables is written to `change_log` by the
`zz_log_change` trigger, with who made it. Changes made in one transaction
share a `batch`, so joining two people or matching a church name shows as one
change. Staff and coaches can read it; nobody writes to it directly. An admin
can put a batch back with `undo_batch()`: it removes what the batch added,
restores what it removed, and sets back only the fields it changed, so later
edits to other fields survive. Putting something back is itself recorded and
can be undone. A spreadsheet load is one very large batch; putting it back
removes everything that load added.

**Backups** (`.github/workflows/backup.yml`, `docs/backups.md`). A nightly
GitHub Actions job that dumps the `public` and `auth` schemas, encrypts the
file, and uploads it to C127-owned storage through rclone, keeping 30 daily
and 12 monthly copies. It needs three repository secrets that only Zane or
C127 can supply and does nothing until they are set. It has never been run
against the real database: the first run and a restore test are still to do.

## What has been tested

- Prototype end to end in a browser, including phone width.
- The first schema's access rules: 24 checks on local Postgres, then confirmed
  on the real project.
- The 1.0 model: 45 checks (constraints and access rules) on an in-memory
  Postgres, then on the real project every read and write the Live tool makes
  was run as Zane's staff user inside a transaction and rolled back.
- Mapbox renders on the live site.

- The Live tool in a browser as Zane (2026-11-18), with invented rows that were
  removed afterwards: add a church with a new coach, edit it, add an advocate,
  log a contact; add a family with two adults, set home types, add a child,
  start a Care Community and make it active, log a contact.

- The preload script: a dry run on the real files, and a rehearsal of the full
  real load on an in-memory Postgres with every migration applied (247
  churches, 703 families, 1,413 people, 97 advocates, 2,113 children, 253 Care
  Communities, all accepted; 191 church names left as typed).
- The Data check page in a browser as Zane with invented rows, since removed:
  matching a name, adding a name as a new church, joining two people, and
  marking two families as different. `match_church_name` and `merge_people`
  also passed 22 checks on the in-memory Postgres. `import_records` was also run on the real project as Zane's
  staff user in a rolled-back transaction.

Not tested: the script's `--load` path against the real project (it needs a
password typed by a person), the Live tool on a real phone or as a coach or advocate, removing a
child, a failed save, Google sign-in (not built), any real C127 file through an
importer.

## Built 2026-12-03 (second round, from the roadmap)

All three 2026-12-03 migrations were applied by Zane in the Supabase SQL
editor (the connector's approval prompt did not reach him) and recorded in
`supabase_migrations.schema_migrations`. Owners were then set in the app's
data, the 39 MyFAM links loaded, and `reroute_follow_ups()` run once.

- **My Next Steps form** (`/next-steps`, public, let through by
  `middleware.ts`). Guests never touch a table: `next_steps_form()` returns the
  choices (`next_step_options.on_form`) and the churches that are not Closed,
  and `submit_next_steps(jsonb)` checks the answer and saves it, so the usual
  trigger makes the follow-ups. It links to a person by email or adds one, and
  never changes an existing person. The same email on the same day (Eastern)
  is one answer. A hidden "website" field catches bots. `vce_responses.social`
  holds the social handle. Settings tab shows the link to share.
- **Families filters** take several values; home type and child age have
  any/all/only.
- **Church MyFAM link** is editable on the church page; the preload reads the
  newer Church Spreadsheet's "Church Name (Click link…)" and "link for myFAM
  CCVO" columns.
- **Catch-up**: "Work through the catch-up emails" on Follow-ups opens the
  oldest-first queue; "Log it and open the next guest" steps through.
- **Advocate details** (`--only advocate-details`, part of a full run):
  events (`people.events`), MLS (Call)/(Prayer), myFAM training, coach
  (`people.owner_id`), clinic month as written (`clinic_note`), and each
  monthly contact cell as contact log entries (`interactions.import_key`
  stops repeats) through `import_advocate_details()`, which only fills blanks.
  Codes follow the tab's Contact Key; VM and "unresponsive" are attempts.
  Shown and editable in the person page's Advocate panel.
- **Map** (`/live/map`, `components/live/HubMap.tsx`, `lib/live/geo.ts`):
  layers, zip filter and zip bubbles (click to list everyone there), a
  drive-time area (Mapbox Isochrone) from an address, a dot or a clicked spot,
  and the list of everyone inside. **Who is near** on a family page uses the
  Matrix API for drive minutes to the closest FAM churches, advocates and
  volunteers.
- **Today** (`/live/today`): reminders due, new follow-ups, no reply after 7
  days (with a nudge to copy), churches due a touchpoint, families at your
  churches and advocates you coach not reached in 30 days.
- **Known guests**: a guest card says when C127 already knew them (earlier
  answers, roles, contacts before).
- **Insights** tab on Experience: answers by month and county (guest's county,
  else church's), center visits, what was ticked, likely to share, wall words,
  and CSV downloads (counts by county; guest list for HubSpot/newsletter).

Not tested in a browser on real data: everything in this section except the
form, which was checked at phone width with the database calls stubbed.
Still to do from the roadmap: the prayer request date (needs the family
spreadsheet's column name), the family connect form (Betsey to send it).

## Phones and the home-screen app

Added 2026-12-05. Zane chose a home-screen web app over an App Store app for
now, and asked for it to feel like the apps people already know. Everything
here is for the Live tool, the two public forms and the sign-in page. The
Prototype is unchanged.

- **Where the layout switches.** The phone chrome and filter chips are used
  below `lg` (1024px, `useIsMobile()` in `lib/live/mobile.ts`). Tables become
  card lists below `md` (768px): each list page renders a
  `<ul className="… md:hidden">` of cards and wraps its table in
  `hidden … md:block`. A tablet gets the tab bar with the tables.
- **`.phone-ui`** (`app/globals.css`) is the class that turns on 16px inputs
  (so iOS does not zoom), 44px tap targets and bigger checkboxes. It is on the
  Live shell, every sheet, the public forms and the sign-in page, and not on
  the Prototype. `--topbar` is the height of the phone top bar, for anything
  that sticks under it.
- **Chrome** (`components/live/MobileChrome.tsx`, passed to `ShellFrame` as
  `mobile`): a top bar (logo, or Back on a record page; the page title fades in
  on scroll; feedback and search), a bottom tab bar (Today, Follow-ups,
  Families, Churches, More) that hides while the keyboard is up, the More sheet
  with every other page, and "search everything" across people, families and
  churches. `PullToRefresh.tsx` re-reads the hub (`refresh()` in the store) on
  a pull down, and after the app has been in the background for five minutes.
- **Sheets** (`components/live/Sheet.tsx`): slide up from the bottom on a
  phone and can be swiped down; the same component is the right-hand panel on
  a computer. Use it for anything that opens over a list. `privateTitle` when
  the title is someone's name.
- **Filters** (`components/live/filters.tsx`): `FilterBar` lays filters out as
  before on a computer, and on a phone as a sticky search box over a row of
  chips that scrolls sideways; a chip opens its choices in a sheet (`Pop`).
  `SelectFilter`, `ToggleFilter` and `SortChip` are the chip forms of a select,
  a checkbox and the table's column sorting. `MultiFilter` and `DateFilter`
  do both themselves.
- **Boards** on a phone show one stage at a time, with a "Move to…" picker on
  each card in place of dragging. Swipe actions on rows were left out on
  purpose: they are easy to trigger by accident beside sideways scrolling.
- **Record pages**: `QuickActions.tsx` gives Call, Text, Email, Directions and
  Website buttons under the name. After a call, text or email the hub offers
  to log it when the person comes back (`c127:log` event). The contact log is a
  "Log a contact" button and a floating + that open a sheet
  (`ContactLog.tsx`). Panels are reordered with `max-lg:contents` and
  `max-lg:order-N` so who to call and the log come first.
- **Installing**: `app/manifest.ts`, `public/icons/*`, `app/apple-icon.png`
  and the `viewport` and `appleWebApp` settings in `app/layout.tsx` make "Add
  to Home Screen" open the hub full screen at `/live`. `middleware.ts` lets
  the manifest and icons through signed out. `InstallHint.tsx` on Today
  explains how, once. There is no service worker and nothing works offline, on
  purpose: C127's records should not be kept on a phone. The icon was cut from
  the white logo; a sharper source file would improve it.
- **Tracking**: a chip's label would include the value picked, so chips carry
  `data-track` with the filter's name alone, and `lib/live/track.ts` reads that
  first. Phone card lists and option lists are `data-private`.
- **How it was checked**: no sign-in to the real hub was used. A small fake
  Supabase server with invented rows stood in for the database
  (`NEXT_PUBLIC_SUPABASE_URL` pointed at it for `next dev`), and every page was
  opened in Chromium at 320, 390 and 768 wide, plus 1440 to confirm the
  computer layout. Not checked: a real iPhone or Android phone, the installed
  app, the map with real tiles, or real records.

## Family Get Connected form

Added 2026-12-03 (migration `20261203060000_family_connect_form.sql`), then
reworked the same day to match C127's HubSpot family form
(51092912.hs-sites.com/family-form, migration `20261203070000`): role, county,
date began, and "Total # of people at home", which opens Name, Year of Birth,
Gender and Relationship for each home member (`family_requests.household`). The
Gender and Relationship choices were not visible in the screenshots and are a
guess (Female/Male; Bio/Foster/Adoptive/Kinship/Guardian). The public page is
`/connect` (`app/connect`, let through by `middleware.ts`). `submit_family_connect(jsonb)` checks and
saves each answer to `family_requests`; the same email on the same day is one
answer and a hidden "website" field catches bots. Answers never create a family
on their own, so the family list stays the source of truth: the Family requests
page (`/live/family-requests`) lists them, and staff "Add as a new family"
(adults, home members born in the last 18 years as children, address, church,
home types, care status "Care Requested" when a Care Community was ticked, the rest in notes and prayer request), tie it to a family
already there, or mark it Not needed. It warns when the email is already a
person in the hub. To use it, point c127.org/connect's button or link at the
hub's `/connect`.

## Promise Serves archive

Added 2026-12-03 from C127's Promise Serves export, the CSV files made for HubSpot.
Zane asked for it to be easy to include or exclude, so it is kept apart from the hub's
records (migration `20261203030000_promise_serves_archive.sql`):

- `ps_*` tables: churches, families (status and timeline), people, links (what a person
  was to a church or family), teams (Care Communities) and their members, events
  (mostly meals) with their people and teams, messages and message links. Staff and
  coaches can read them; nobody writes to them from the app. They are not in
  `change_log`.
- Each archive record carries the hub record it matches: `ps_people.person_id` (same
  email), `ps_churches.church_id` (same name or alias), `ps_families.family_id`
  (through its matched adults). `link_promise_serves()` fills blanks and can be run
  again after the hub changes.
- Loaded by `node scripts/promise-serves.mjs [--dir folder] --load`, which needs a hub
  sign-in. Children are kept only as name and type under their family (`ps_children`,
  migration `20261203040000`, Zane's choice). Running it again adds only what is missing.
  `select remove_promise_serves();` (admins) empties the archive.
- In the Live tool: "From Promise Serves" panels on person, family and church pages
  (`components/live/PromiseServes.tsx`) and the Promise Serves page
  (`/live/promise-serves`) listing everyone, in the hub or not, and the Care
  Communities. Each person can hide all of it with one switch, kept in their browser
  (`usePsShown` in `lib/live/ps.ts`).
- The export's family notes and logs carry no family, so they are loaded but show
  nowhere yet.
- Duplicates: Promise Serves often kept one person as several records. The archive
  page shows records with the same name as one person when their emails don't
  disagree (names shared by more than 5 records are placeholders and are left apart).
  Same name with different emails shows "Same as another?", and staff answer Same
  person or Different people; answers are in `ps_same` (`ps_mark_same()`, migration
  `20261203050000`). Joining shares the hub link, and `ps_share_links()` does the
  same for automatic groups.

## Known limits

Live tool:

- No import screen. Records come from the preload script or are added by hand.
- People are edited on the People screen (`/live/people`), which also has the
  combinable filters: tag or role, church, home type, county, city, contact
  details. A person cannot yet be added on their own, added to an existing
  family, or given a new role. Advocate onboarding is edited on the person's
  page, and only exists once their church is matched.
- The map only shows records whose address has been looked up: the "Place on
  the map" button on `/live/map` (or a family's "Who is near" panel) looks
  addresses up through Mapbox from the browser and saves lat/lng. Changing an
  address clears its point so it is looked up again.
- Every table is loaded into the browser at once. Fine for C127's size; the
  contact log is the first thing to page if Promise Serves history is loaded.
- Nothing sends email or texts.

Prototype (unchanged from the first demo): reminders are computed in the
browser, "Send this follow-up" only records the touch, the Volunteer view and
Family request screens are previews, gifts are a table only, and the map
legend shows churches as squares where Mapbox draws circles.

## Next steps, in rough order

1. **Zane runs the preload** (`node scripts/preload.mjs --load`). Then C127
   staff need the Live tool deployed and their own `staff` accounts before
   they can work through the Data check page. When the cleaned family
   spreadsheet arrives, decide how the second load treats what is already
   there.
2. **Load the Experience data** (`node scripts/preload.mjs --only experience
   --load`), then set the named owners on the "Who follows up" tab. After
   that, a public "My Next Steps" form that writes to the hub. Background on
   the sources: `CCC_Visitors2026.xlsx` and "My Next Steps VCE
   (Responses).xlsx" are in `../C127 Historic Docs`. Answers after 2026-10-14
   are in HubSpot. Named owners are blank on purpose and are set in the app,
   so no staff names live in the repo.
3. **Edit screens** for adults and church people; advocate onboarding.
4. **Sign-ups stay on for now**, because the Users page relies on them. An
   account with no role sees nothing. To turn them off, move account creation
   to a server route that uses the service role key. Google sign-in is
   deferred: email and password for now.
5. Later: geocoding and the match map on real addresses, events with
   attendance, linking gifts to people, email and text sending.

Open questions for C127: the age band cut-offs (Preschool 0–4, Elementary
5–10, Middle 11–13, Teen 14–17 are a guess, and the spreadsheet's `MH` columns
are unexplained); whether advocates should see children's names and the
contact log; whether Jeremy's HubSpot automation pauses (Rechaud to decide).

Promise Serves was due to retire on 2026-11-20. The 2026-11-16 export is in
`../C127 Historic Docs/PS Dump 11_16_26`. Its `people.csv` has no phone numbers
and addresses for about a third of people.

Supabase's advisor flags `public.rls_auto_enable()`, a function that is not in
this repo's migrations and that anyone can call. Its origin is unknown.

## The working session with C127

Planned as 2 to 3 hours. The agreed framing: leave with one real piece working
on their real data, plus an agreed map of everything else. Outline: pick the
one piece (the family spreadsheet is the recommendation), map their data model
on a whiteboard, import churches then families live, let a coach drive while
changes are made on the spot, then decide roles, a C127 backup person and the
next piece.

## How Zane likes the proposal worded

These came from his edits to the two-option page and deck. Follow them in
anything written for C127:

- Plain and warm. No statistics callouts, no "estimates" disclaimers, no
  "prepared by" footers.
- Option 1's weakness is that HubSpot is not built for churches: C127-specific
  things must be added, and irrelevant HubSpot features create noise. Its risk
  is the effort of building each workflow by hand.
- Option 2 leads with being fully customizable to anything C127 needs now or
  later. C127 becomes responsible for the system. Zane gets them up and running
  and coaches whoever C127 picks as its own backup.
- Churches and volunteers use the tool "wherever they want, whether their
  phones or their computers."
- Say that the data and structure already set up in HubSpot and MyFam carry
  over. Do not say the setup is lost.
- Do not compare the options on "if the key person leaves" or "cost of
  changing your mind."

## Running it locally

```bash
npm install
npm run dev
```

Open http://localhost:3000. Without a `.env.local`, the app still points at the
C127 Supabase project through the fallbacks in `next.config.mjs`, so the Live
tool on a laptop works on the real records. The map uses the drawn fallback
unless `NEXT_PUBLIC_MAPBOX_TOKEN` is set.

After a schema change, add a new file under `supabase/migrations` and apply it
to the project, so the repo and the database stay in step.
