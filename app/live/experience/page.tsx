'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { Board } from '@/components/live/Board';
import { DateFilter, fitsAll, type DateConditions } from '@/components/live/DateFilter';
import { Insights } from '@/components/live/experience/Insights';
import { EmailPreview } from '@/components/live/experience/EmailPreview';
import { GuestDetail, stageTone, trackTone } from '@/components/live/experience/GuestDetail';
import { Settings, Workflow } from '@/components/live/experience/Settings';
import { ChurchSelect } from '@/components/live/fields';
import { ChurchLink, PersonLink } from '@/components/live/links';
import { MultiFilter, type MatchMode } from '@/components/live/MultiFilter';
import { SortTh, ViewSwitch, sortRows, type SortState } from '@/components/live/sort';
import { FilterBar, SelectFilter, SortChip, ToggleFilter } from '@/components/live/filters';
import { Count, Initials, PageHeader, RowArrow } from '@/components/live/Header';
import { Sheet } from '@/components/live/Sheet';
import { Badge, Pager, Panel } from '@/components/ui';
import { BOARD_COLUMNS, buildGuests, columnStage, guestStage, isOpen, ms, reminderDue, stageName, tracksMatch, type Guest, type Task } from '@/lib/live/guests';
import { churchLabel } from '@/lib/live/match';
import { useSticky } from '@/lib/live/sticky';
import { useLive } from '@/lib/live/store';
import { QUEUES, STAGES, personName, type Response, type Stage, type Track } from '@/lib/live/types';
import { daysSince, fmtDateLong, num } from '@/lib/util';

// Experience follow-up: every guest who filled in "My Next Steps", what they
// said they would like to do, and who is following up with them. One card per
// guest, with their follow-ups under it and one email that covers them all.

const TABS = ['Follow-ups', "Guests' answers", 'Workflow', 'Insights', 'Emails', 'Settings'] as const;
type Tab = (typeof TABS)[number];
const PER = 50;
const OPEN_STAGES: Stage[] = ['To do', 'Reached out', 'Responded'];

/** Someone C127 already knew before this answer: an earlier answer, a role, or a logged contact. */
const isReturning = (g: Guest) => g.returning.earlierAnswers.length > 0 || g.returning.roles.length > 0 || g.returning.contactsBefore > 0;

export default function ExperiencePage() {
  const live = useLive();
  const [tab, setTab] = useSticky<Tab>('experience.tab2', 'Follow-ups');
  const guests = useMemo(
    () => buildGuests(live),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [live.followUps, live.responses, live.nextSteps, live.people, live.churches, live.staff, live.interactions, live.settings, live.roles],
  );
  const waiting = guests.filter((g) => g.tasks.some((t) => t.f.stage === 'To do')).length;
  const moving = guests.filter((g) => !g.tasks.some((t) => t.f.stage === 'To do') && g.tasks.some((t) => isOpen(t.f.stage))).length;

  return (
    <>
      <PageHeader title="Experience follow-up" sub="Everyone who told us their next step after the Vulnerable Child Experience, one card per guest, and one email that covers everything they ticked." />
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div className="no-scrollbar -mx-4 flex max-w-[100vw] gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0 lg:flex-wrap" role="tablist">
          {TABS.map((t) => (
            <button key={t} role="tab" aria-selected={tab === t} onClick={(e) => { setTab(t); e.currentTarget.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); }} className={`h-10 shrink-0 whitespace-nowrap rounded-full border px-4 text-sm font-semibold active:scale-[0.97] lg:h-auto lg:rounded-md lg:px-3 lg:py-1.5 ${tab === t ? 'border-brand bg-brand text-white' : 'border-line bg-white text-ink hover:border-brand'}`}>
              {t}
            </button>
          ))}
        </div>
        <div className="text-xs text-ink-soft lg:text-sm">
          <span className="num font-semibold text-warn">{num(waiting)}</span> guests waiting for a first touch · <span className="num font-semibold text-ink">{num(moving)}</span> in conversation · <span className="num font-semibold text-ink">{num(live.responses.length)}</span> answers in all
        </div>
      </div>
      {tab === 'Follow-ups' && <FollowUps guests={guests} />}
      {tab === "Guests' answers" && <Answers />}
      {tab === 'Insights' && <Insights />}
      {tab === 'Emails' && <EmailPreview />}
      {tab === 'Workflow' && <Workflow />}
      {tab === 'Settings' && <Settings />}
    </>
  );
}

// ---------------------------------------------------------------------------
// Follow-ups: one row or card per guest
// ---------------------------------------------------------------------------
function FollowUps({ guests }: { guests: Guest[] }) {
  const { staff, nextSteps, profile, updateFollowUps } = useLive();
  const me = staff.find((s) => s.id === profile?.coachId || (!!s.email && s.email === profile?.email?.toLowerCase()) || s.name.toLowerCase() === (profile?.fullName ?? '').toLowerCase())?.id;
  const [view, setView] = useSticky<'table' | 'board'>('experience.view2', 'board');
  const [whose, setWhoseRaw] = useSticky<string[]>('experience.whose2', me ? [me] : []);
  const [whoseTouched, setWhoseTouched] = useSticky('experience.whoseTouched', false);
  const setWhose = (v: string[]) => { setWhoseTouched(true); setWhoseRaw(v); };
  // Start on your own follow-ups, once the staff list has loaded, unless you have picked something else.
  useEffect(() => {
    if (me && !whoseTouched) setWhoseRaw([me]);
  }, [me, whoseTouched, setWhoseRaw]);
  const [tracks, setTracks] = useSticky<string[]>('experience.tracks', []);
  const [mode, setMode] = useSticky<MatchMode>('experience.mode', 'any');
  const [stages, setStages] = useSticky<string[]>('experience.stages', OPEN_STAGES);
  const [age, setAge] = useSticky<'all' | 'catch-up' | 'recent'>('experience.age', 'all');
  const [remindersOnly, setRemindersOnly] = useSticky('experience.reminders', false);
  const [dates, setDates] = useSticky<DateConditions>('experience.dates', {});
  const [q, setQ] = useSticky('experience.q', '');
  const [sort, setSort] = useSticky<SortState>('experience.sort', { by: 'visited', dir: -1 });
  const [page, setPage] = useSticky('experience.page', 0);
  const [openKey, setOpenKey] = useState<string | null>(null);
  // A link from a person's page opens their follow-ups here.
  useEffect(() => {
    const k = new URLSearchParams(window.location.search).get('guest');
    if (k) setOpenKey(k);
  }, []);

  const reset = (fn: () => void) => { fn(); setPage(0); };
  const trackList = useMemo(() => [...new Set(nextSteps.map((n) => n.track))] as Track[], [nextSteps]);
  const needle = q.trim().toLowerCase();
  const mineOf = (g: Guest): Task[] =>
    whose.length === 0 ? g.tasks : g.tasks.filter((t) => whose.some((w) => (w.startsWith('q:') ? t.f.queue === w.slice(2) : t.f.staffId === w)));

  // Everything but the next-step and stage filters, so the counts show what those would find.
  const base = guests
    .map((g) => ({ g, mine: mineOf(g) }))
    .filter(({ g, mine }) =>
      mine.length > 0 &&
      (age === 'all' || (age === 'catch-up' ? g.catchUp : !g.catchUp)) &&
      (!remindersOnly || reminderDue(mine)) &&
      (!needle || g.name.toLowerCase().includes(needle) || g.churchText.toLowerCase().includes(needle)) &&
      fitsAll({ answered: g.answered }, dates),
    );
  const counts = trackList
    .map((t) => ({ t, any: base.filter(({ g }) => g.tracks.includes(t)).length, only: base.filter(({ g }) => tracksMatch(g.tracks, [t], 'only')).length }))
    .filter((c) => c.any > 0);
  const scoped = base.filter(({ g }) => tracksMatch(g.tracks, tracks, mode));
  const filtered = scoped.filter(({ mine }) => stages.length === 0 || stages.includes(stageName(guestStage(mine))));
  const get: Record<string, (r: { g: Guest; mine: Task[] }) => string | number> = {
    guest: (r) => r.g.name,
    track: (r) => r.g.tracks.join(','),
    church: (r) => r.g.churchText,
    owner: (r) => r.mine[0]?.ownerLabel ?? '',
    stage: (r) => STAGES.indexOf(guestStage(r.mine)),
    visited: (r) => r.g.answered,
  };
  const rows = sortRows(filtered, get[sort.by] ?? get.visited, sort.dir);
  const boardRows = sortRows(scoped, (r) => r.g.answered, -1);
  const ordered = view === 'table' ? rows : boardRows;
  const open = guests.find((g) => g.key === openKey);
  const nextAfter = (key: string) => {
    const i = ordered.findIndex((r) => r.g.key === key);
    const next = ordered.slice(i + 1).find((r) => r.mine.some((t) => isOpen(t.f.stage)));
    setOpenKey(next ? next.g.key : null);
  };
  // The one-time catch-up: step through older guests nobody has started, one email after another.
  const catchUpQueue = sortRows(base.filter(({ g, mine }) => g.catchUp && guestStage(mine) === 'To do'), (r) => r.g.answered, -1);
  const startCatchUp = () => {
    reset(() => { setAge('catch-up'); setTracks([]); });
    setOpenKey(catchUpQueue[0]?.g.key ?? null);
  };
  const owners = (mine: Task[]) => [...new Set(mine.map((t) => t.ownerLabel))].join(', ');

  const whoseOptions = [
    ...(me ? [{ value: me, label: 'Mine' }] : []),
    ...QUEUES.map((x) => ({ value: `q:${x}`, label: `${x} queue` })),
    ...staff.filter((s) => s.id !== me).map((s) => ({ value: s.id, label: s.name })),
  ];

  return (
    <>
      <Panel>
        <FilterBar
          className="flex flex-wrap items-end gap-3 border-b border-line p-4"
          search={
            <div className="order-5 min-w-[10rem] flex-1">
              <label htmlFor="fu-q" className="label">Search</label>
              <input id="fu-q" className="field" placeholder="Guest or church" value={q} onChange={(e) => reset(() => setQ(e.target.value))} />
            </div>
          }
        >
          <div className="order-first shrink-0 lg:order-last"><ViewSwitch view={view} onChange={setView} /></div>
          {view === 'table' && <SortChip options={[{ col: 'visited', label: 'Date answered' }, { col: 'guest', label: 'Guest' }, { col: 'stage', label: 'Stage' }, { col: 'church', label: 'Church' }, { col: 'owner', label: 'Who it is with' }]} sort={sort} onSort={setSort} />}
          <MultiFilter id="fu-whose" label="Whose" options={whoseOptions} value={whose} onChange={(v) => reset(() => setWhose(v))} allLabel="Everyone’s" />
          <MultiFilter id="fu-track" label="Next step" options={trackList.map((t) => ({ value: t, label: t, count: base.filter(({ g }) => g.tracks.includes(t)).length }))} value={tracks} onChange={(v) => reset(() => setTracks(v))} mode={mode} onMode={(m) => reset(() => setMode(m))} />
          {view === 'table' && <MultiFilter id="fu-stage" label="Stage" options={BOARD_COLUMNS.map((s) => ({ value: s, label: s }))} value={stages} onChange={(v) => reset(() => setStages(v))} allLabel="All stages" />}
          <SelectFilter id="fu-age" label="Guests" value={age} off="all" onChange={(v) => reset(() => setAge(v as typeof age))} options={[{ value: 'all', label: 'All' }, { value: 'recent', label: 'Recent' }, { value: 'catch-up', label: 'Catch-up (older)' }]} />
          <div className="order-6 shrink-0"><DateFilter fields={[{ key: 'answered', label: 'Answered My Next Steps' }]} value={dates} onChange={(v) => reset(() => setDates(v))} /></div>
          <div className="order-7 shrink-0"><ToggleFilter label="Reminders due" on={remindersOnly} onChange={(v) => reset(() => setRemindersOnly(v))} /></div>
        </FilterBar>

        {catchUpQueue.length > 0 && (
          <div className="border-b border-line p-3 lg:hidden">
            <button className="btn-primary w-full rounded-xl" onClick={startCatchUp}>
              Work through the catch-up emails <span className="num">({catchUpQueue.length})</span>
            </button>
          </div>
        )}
        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto whitespace-nowrap border-b border-line px-4 py-2 text-xs lg:flex-wrap lg:whitespace-normal" aria-label="What guests ticked">
          {catchUpQueue.length > 0 && (
            <button className="order-last ml-auto hidden rounded-full bg-brand px-3 py-1 font-semibold text-white hover:bg-brand-dark lg:block" onClick={startCatchUp} title="Opens the first older guest nobody has started. Log each one to open the next.">
              Work through the catch-up emails <span className="num">({catchUpQueue.length})</span>
            </button>
          )}
          <span className="text-ink-soft">Ticked:</span>
          {counts.map((c) => (
            <span key={c.t} className="inline-flex shrink-0 overflow-hidden rounded-full border border-line">
              <button className={`px-2.5 py-1.5 font-semibold hover:bg-brand-light lg:px-2 lg:py-0.5 ${tracks.length === 1 && tracks[0] === c.t && mode === 'any' ? 'bg-brand-light' : ''}`} onClick={() => reset(() => { setTracks([c.t]); setMode('any'); })}>
                {c.t} <span className="num">{c.any}</span>
              </button>
              {c.only !== c.any && (
                <button className={`border-l border-line px-2.5 py-1.5 text-ink-soft hover:bg-brand-light lg:px-2 lg:py-0.5 ${tracks.length === 1 && tracks[0] === c.t && mode === 'only' ? 'bg-brand-light' : ''}`} onClick={() => reset(() => { setTracks([c.t]); setMode('only'); })}>
                  only <span className="num">{c.only}</span>
                </button>
              )}
            </span>
          ))}
          {(tracks.length > 0 || stages.length !== OPEN_STAGES.length) && <button className="ml-1 font-semibold text-brand-dark underline" onClick={() => reset(() => { setTracks([]); setStages(OPEN_STAGES); })}>Clear</button>}
        </div>

        {view === 'table' ? (
          <>
            <Count n={rows.length} one="guest" many="guests" />
            {/* Phones: one row per guest; tapping it opens the guest and their email. */}
            <ul className="divide-y divide-line border-t border-line md:hidden" data-private>
              {rows.slice(page * PER, page * PER + PER).map(({ g, mine }) => {
                const st = guestStage(mine);
                return (
                  <li key={g.key}>
                    <button className="press flex w-full items-center gap-3 px-4 py-3 text-left" onClick={() => setOpenKey(g.key)}>
                      <Initials name={g.name} />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline justify-between gap-3">
                          <span className="truncate text-[15px] font-semibold">{g.name}</span>
                          <span className={`shrink-0 text-xs ${st === 'To do' && daysSince(g.answered) > 7 ? 'font-semibold text-warn' : 'text-ink-soft'}`}>{fmtDateLong(g.answered)}</span>
                        </span>
                        <span className="block truncate text-xs text-ink-soft">{[g.churchText || 'No church given', owners(mine)].filter(Boolean).join(' · ')}</span>
                        <span className="mt-1.5 flex flex-wrap gap-1">
                          <Badge tone={stageTone(st)}>{stageName(st)}</Badge>
                          {reminderDue(mine) && <Badge tone="warn">Reminder</Badge>}
                          {g.tracks.map((t) => <Badge key={t} tone={trackTone(t)}>{t}</Badge>)}
                          {g.catchUp && <Badge tone="gray">Catch-up</Badge>}
                          {isReturning(g) && <Badge tone="brand">Known</Badge>}
                        </span>
                      </span>
                      <RowArrow />
                    </button>
                  </li>
                );
              })}
              {rows.length === 0 && <li className="px-4 py-10 text-center text-sm text-ink-soft">{guests.length === 0 ? 'No follow-ups yet. They appear as soon as a guest’s answers come in.' : 'Nothing matches those choices.'}</li>}
            </ul>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full">
                <thead className="border-y border-line bg-paper">
                  <tr>
                    <SortTh col="guest" label="Guest" sort={sort} onSort={setSort} />
                    <SortTh col="track" label="Next steps" sort={sort} onSort={setSort} />
                    <SortTh col="church" label="Church" sort={sort} onSort={setSort} />
                    <SortTh col="owner" label="With" sort={sort} onSort={setSort} />
                    <SortTh col="stage" label="Stage" sort={sort} onSort={setSort} />
                    <SortTh col="visited" label="Answered" sort={sort} onSort={setSort} />
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(page * PER, page * PER + PER).map(({ g, mine }) => {
                    const st = guestStage(mine);
                    return (
                      <tr key={g.key} onClick={() => setOpenKey(g.key)} className="cursor-pointer border-b border-line last:border-0 hover:bg-brand-light/50">
                        <td className="td" data-private>{g.personId ? <PersonLink id={g.personId}>{g.name}</PersonLink> : <span className="font-semibold">{g.name}</span>}{g.catchUp && <span className="ml-1.5"><Badge tone="gray">Catch-up</Badge></span>}{isReturning(g) && <span className="ml-1.5"><Badge tone="brand">Known</Badge></span>}</td>
                        <td className="td"><div className="flex flex-wrap gap-1">{g.tracks.map((t) => <Badge key={t} tone={trackTone(t)}>{t}</Badge>)}</div></td>
                        <td className="td" data-private>{g.church ? <ChurchLink id={g.church.id}>{g.churchText}</ChurchLink> : g.churchText ? <span className="text-ink-soft">&ldquo;{g.churchText}&rdquo;</span> : <span className="text-ink-faint">–</span>}</td>
                        <td className="td">{owners(mine)}</td>
                        <td className="td whitespace-nowrap"><Badge tone={stageTone(st)}>{stageName(st)}</Badge>{reminderDue(mine) && <span className="ml-1"><Badge tone="warn">Reminder</Badge></span>}</td>
                        <td className={`td whitespace-nowrap ${st === 'To do' && daysSince(g.answered) > 7 ? 'font-semibold text-warn' : 'text-ink-soft'}`}>{fmtDateLong(g.answered)}</td>
                      </tr>
                    );
                  })}
                  {rows.length === 0 && <tr><td colSpan={6} className="td py-10 text-center text-ink-soft">{guests.length === 0 ? 'No follow-ups yet. They appear as soon as a guest’s answers come in.' : 'Nothing matches those choices.'}</td></tr>}
                </tbody>
              </table>
            </div>
            <Pager page={page} pages={Math.ceil(rows.length / PER)} onPage={setPage} />
          </>
        ) : (
          <div className="p-4">
            <p className="mb-3 hidden text-xs text-ink-soft lg:block">One card per guest. Drag a card to move their follow-ups to another stage, or click it for the guest and their email.</p>
            <Board
              columns={BOARD_COLUMNS}
              items={boardRows}
              columnOf={(r) => stageName(guestStage(r.mine))}
              idOf={(r) => r.g.key}
              onMove={(r, to) => updateFollowUps(r.mine.map((t) => t.f.id), { stage: columnStage(to) })}
              tone={(s) => (s === 'To do' ? 'bg-warn' : s === 'Reached out' ? 'bg-brand' : s === 'Responded' ? 'bg-brand-dark' : s === 'Step taken' ? 'bg-good' : 'bg-ink-faint')}
              card={({ g, mine }) => (
                <button data-private className="block w-full text-left" onClick={() => setOpenKey(g.key)}>
                  <div className="font-semibold text-brand-deep">{g.name}</div>
                  <div className="mt-1 flex flex-wrap gap-1">{g.tracks.filter((t) => t !== 'Already involved' || g.tracks.length === 1).map((t) => <Badge key={t} tone={trackTone(t)}>{t}</Badge>)}</div>
                  <div className="mt-1 truncate text-xs text-ink-soft">{g.churchText || 'No church given'}</div>
                  <div className="mt-0.5 flex justify-between gap-2 text-xs text-ink-soft"><span className="truncate">{owners(mine)}</span><span className="num shrink-0">{fmtDateLong(g.answered)}</span></div>
                  {(reminderDue(mine) || g.catchUp || isReturning(g)) && <div className="mt-1 flex gap-1">{reminderDue(mine) && <Badge tone="warn">Reminder due</Badge>}{g.catchUp && <Badge tone="gray">Catch-up</Badge>}{isReturning(g) && <Badge tone="brand">Known</Badge>}</div>}
                </button>
              )}
            />
          </div>
        )}
      </Panel>

      <Sheet tall privateTitle open={!!open} onClose={() => setOpenKey(null)} title={open ? open.name : ''}>
        {open && <GuestDetail key={open.key} guest={open} onNext={() => nextAfter(open.key)} />}
      </Sheet>
    </>
  );
}

// ---------------------------------------------------------------------------
// Guests' answers
// ---------------------------------------------------------------------------
function Answers() {
  const { responses, nextSteps, churches, people } = useLive();
  const [dates, setDates] = useSticky<DateConditions>('answers.dates', {});
  const [q, setQ] = useSticky('answers.q', '');
  const [sort, setSort] = useSticky<SortState>('answers.sort', { by: 'date', dir: -1 });
  const [page, setPage] = useSticky('answers.page', 0);
  const [adding, setAdding] = useState(false);
  const churchById = useMemo(() => new Map(churches.map((c) => [c.id, c])), [churches]);
  const personById = useMemo(() => new Map(people.map((p) => [p.id, p])), [people]);
  const trackOf = useMemo(() => new Map(nextSteps.map((n) => [n.key, n.track])), [nextSteps]);
  const name = (r: Response) => personName(r.personId ? personById.get(r.personId) : undefined) || `${r.firstName} ${r.lastName}`.trim() || 'Guest';
  const churchOf = (r: Response) => (r.churchId && churchById.get(r.churchId) ? churchLabel(churchById.get(r.churchId)!) : r.homeChurchText);
  const needle = q.trim().toLowerCase();
  const get: Record<string, (r: Response) => string | number | null> = {
    date: (r) => ms(r.submittedAt),
    guest: (r) => name(r),
    church: (r) => churchOf(r),
    steps: (r) => r.nextSteps.length,
    invite: (r) => r.likelyToInvite,
  };
  const rows = sortRows(responses.filter((r) => (!needle || name(r).toLowerCase().includes(needle) || churchOf(r).toLowerCase().includes(needle)) && fitsAll({ answered: ms(r.submittedAt) }, dates)), get[sort.by] ?? get.date, sort.dir);

  return (
    <>
      <Panel>
        <FilterBar
          className="flex flex-wrap items-end justify-between gap-3 border-b border-line p-4"
          search={
            <div className="min-w-[14rem] flex-1">
              <label htmlFor="an-q" className="label">Search</label>
              <input id="an-q" className="field lg:max-w-md" placeholder="Guest or church" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} />
            </div>
          }
        >
          <SortChip options={[{ col: 'date', label: 'Date answered' }, { col: 'guest', label: 'Guest' }, { col: 'church', label: 'Church' }]} sort={sort} onSort={setSort} />
          <DateFilter fields={[{ key: 'answered', label: 'Answered My Next Steps' }]} value={dates} onChange={(v) => { setDates(v); setPage(0); }} />
          <button className="btn-primary shrink-0 whitespace-nowrap rounded-full lg:rounded-md" onClick={() => setAdding(true)}>Add an answer by hand</button>
        </FilterBar>
        <Count n={rows.length} one="answer" many="answers" />
        <ul className="divide-y divide-line border-t border-line md:hidden" data-private>
          {rows.slice(page * PER, page * PER + PER).map((r) => {
            const tracksOf = [...new Set(r.nextSteps.map((k) => trackOf.get(k)).filter((t): t is Track => !!t))];
            const inner = (
              <>
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="truncate text-[15px] font-semibold">{name(r)}</span>
                    <span className="shrink-0 text-xs text-ink-soft">{fmtDateLong(ms(r.submittedAt))}</span>
                  </span>
                  <span className="block truncate text-xs text-ink-soft">{churchOf(r) || 'No church given'}{r.likelyToInvite ? ` · would invite others ${r.likelyToInvite} of 5` : ''}</span>
                  <span className="mt-1.5 flex flex-wrap gap-1">{tracksOf.map((t) => <Badge key={t} tone={trackTone(t)}>{t}</Badge>)}</span>
                </span>
                {r.personId && <RowArrow />}
              </>
            );
            return (
              <li key={r.id}>
                {r.personId ? <Link href={`/live/people/${r.personId}`} className="press flex items-center gap-3 px-4 py-3">{inner}</Link> : <div className="flex items-center gap-3 px-4 py-3">{inner}</div>}
              </li>
            );
          })}
          {rows.length === 0 && <li className="px-4 py-10 text-center text-sm text-ink-soft">{responses.length === 0 ? 'No answers yet.' : 'Nothing matches that search.'}</li>}
        </ul>
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full">
            <thead className="border-y border-line bg-paper">
              <tr>
                <SortTh col="date" label="Answered" sort={sort} onSort={setSort} />
                <SortTh col="guest" label="Guest" sort={sort} onSort={setSort} />
                <SortTh col="church" label="Church" sort={sort} onSort={setSort} />
                <SortTh col="steps" label="Next steps" sort={sort} onSort={setSort} />
                <SortTh col="invite" label="Would invite others" sort={sort} onSort={setSort} right />
              </tr>
            </thead>
            <tbody>
              {rows.slice(page * PER, page * PER + PER).map((r) => (
                <tr key={r.id} className="border-b border-line last:border-0">
                  <td className="td whitespace-nowrap text-ink-soft">{fmtDateLong(ms(r.submittedAt))}</td>
                  <td className="td">{r.personId ? <PersonLink id={r.personId}>{name(r)}</PersonLink> : name(r)}</td>
                  <td className="td">{r.churchId ? <ChurchLink id={r.churchId}>{churchOf(r)}</ChurchLink> : churchOf(r) ? <span className="text-ink-soft">&ldquo;{churchOf(r)}&rdquo;</span> : <span className="text-ink-faint">–</span>}</td>
                  <td className="td"><div className="flex flex-wrap gap-1">{[...new Set(r.nextSteps.map((k) => trackOf.get(k)).filter((t): t is Track => !!t))].map((t) => <Badge key={t} tone={trackTone(t)}>{t}</Badge>)}</div></td>
                  <td className="td num text-right">{r.likelyToInvite ? `${r.likelyToInvite} of 5` : <span className="text-ink-faint">–</span>}</td>
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan={5} className="td py-10 text-center text-ink-soft">{responses.length === 0 ? 'No answers yet.' : 'Nothing matches that search.'}</td></tr>}
            </tbody>
          </table>
        </div>
        <Pager page={page} pages={Math.ceil(rows.length / PER)} onPage={setPage} />
      </Panel>
      <Sheet tall open={adding} onClose={() => setAdding(false)} title="Add an answer by hand">
        {adding && <AddAnswer onDone={() => setAdding(false)} />}
      </Sheet>
    </>
  );
}

function AddAnswer({ onDone }: { onDone: () => void }) {
  const { churches, nextSteps, addResponse } = useLive();
  const [f, setF] = useState({ firstName: '', lastName: '', email: '', phone: '', homeChurchText: '', comments: '' });
  const [churchId, setChurchId] = useState<string | null>(null);
  const [steps, setSteps] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const field = (k: keyof typeof f) => ({ value: f[k], onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value }) });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const ok = await addResponse({ ...f, churchId, nextSteps: steps });
    setBusy(false);
    if (ok) onDone();
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <p className="text-sm text-ink-soft">For a guest who told you in person, or filled the form in on paper. Their follow-ups are made as soon as you save.</p>
      <div className="grid grid-cols-2 gap-2">
        <div><label htmlFor="aa-fn" className="label">First name</label><input id="aa-fn" className="field" required {...field('firstName')} /></div>
        <div><label htmlFor="aa-ln" className="label">Last name</label><input id="aa-ln" className="field" {...field('lastName')} /></div>
        <div><label htmlFor="aa-ph" className="label">Phone</label><input id="aa-ph" type="tel" className="field" {...field('phone')} /></div>
        <div><label htmlFor="aa-em" className="label">Email</label><input id="aa-em" type="email" className="field" {...field('email')} /></div>
      </div>
      <div>
        <label htmlFor="aa-church" className="label">Their church</label>
        <ChurchSelect id="aa-church" value={churchId} onChange={setChurchId} churches={churches} empty="None, or not in the list" />
        {!churchId && <input aria-label="Their church, if it is not in the list" className="field mt-2" placeholder="Type the church if it is not in the list" {...field('homeChurchText')} />}
      </div>
      <fieldset>
        <legend className="label">What they would like to do (tick all that apply)</legend>
        <div className="space-y-1.5">
          {nextSteps.filter((n) => n.active).map((n) => (
            <label key={n.key} className="flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-1" checked={steps.includes(n.key)} onChange={(e) => setSteps(e.target.checked ? [...steps, n.key] : steps.filter((k) => k !== n.key))} />
              <span>{n.label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div><label htmlFor="aa-co" className="label">Anything else they said</label><textarea id="aa-co" className="field" rows={2} {...field('comments')} /></div>
      <button type="submit" className="btn-primary w-full" disabled={busy || !f.firstName.trim() || steps.length === 0}>{busy ? 'Saving…' : 'Save and make the follow-ups'}</button>
    </form>
  );
}

