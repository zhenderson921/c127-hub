'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { lastContact } from '@/components/live/ContactLog';
import { DateFilter, fitsAll, toMs, type DateConditions } from '@/components/live/DateFilter';
import { Board } from '@/components/live/Board';
import { ChurchLink } from '@/components/live/links';
import { SortTh, ViewSwitch, sortRows, type SortState } from '@/components/live/sort';
import { FilterBar, SelectFilter, SortChip } from '@/components/live/filters';
import { PageHeader, RowArrow } from '@/components/live/Header';
import { Sheet } from '@/components/live/Sheet';
import { Badge, Panel } from '@/components/ui';
import { useSticky } from '@/lib/live/sticky';
import { useLive } from '@/lib/live/store';
import { CHURCH_STATUSES, SERVING_STATUSES, type ChurchStatus } from '@/lib/live/types';
import { ago, daysSince, fmtDateLong, num } from '@/lib/util';

const statusTone = (s: ChurchStatus) =>
  SERVING_STATUSES.includes(s) ? 'good' : s === 'Active Prospect' || s === 'Informed' ? 'brand' : s === 'On Hold' || s === 'Needs Re-engagement' ? 'warn' : s === 'Closed' || s === 'Not Interested' ? 'alert' : 'gray';
/** Statuses where nobody is expected to be in regular contact. */
const QUIET: ChurchStatus[] = ['Potential Prospect', 'Closed', 'Not Interested'];
const day = (d: string) => (d ? fmtDateLong(new Date(`${d}T12:00:00`).getTime()) : '');
const overdue = (d: string) => !!d && new Date(`${d}T23:59:59`).getTime() < Date.now();

export default function LiveChurchesPage() {
  const { churches, staff, families, roles, interactions, updateChurch } = useLive();
  const router = useRouter();
  const [q, setQ] = useSticky('churches.q', '');
  const [status, setStatus] = useSticky('churches.status', 'All');
  const [coach, setCoach] = useSticky('churches.coach', 'All');
  const [dates, setDates] = useSticky<DateConditions>('churches.dates', {});
  const [view, setView] = useSticky<'table' | 'board'>('churches.view', 'table');
  const [sort, setSort] = useSticky<SortState>('churches.sort', { by: 'church', dir: 1 });
  const [adding, setAdding] = useState(false);

  const staffName = useMemo(() => Object.fromEntries(staff.map((s) => [s.id, s.name])), [staff]);
  const famCount = useMemo(() => {
    const m: Record<string, number> = {};
    for (const f of families) if (f.servingChurchId && f.familyStatus !== 'Closed') m[f.servingChurchId] = (m[f.servingChurchId] || 0) + 1;
    return m;
  }, [families]);
  const advocateCount = useMemo(() => {
    const m: Record<string, number> = {};
    for (const r of roles) if (r.churchId && r.role === 'Advocate' && r.status === 'Active') m[r.churchId] = (m[r.churchId] || 0) + 1;
    return m;
  }, [roles]);
  const contactBy = useMemo(() => {
    const groups: Record<string, typeof interactions> = {};
    for (const i of interactions) if (i.churchId) (groups[i.churchId] ||= []).push(i);
    return groups;
  }, [interactions]);

  const needle = q.trim().toLowerCase();
  // The board shows every status as its own column, so the status tiles only narrow the table.
  const scoped = churches.filter(
    (c) =>
      (coach === 'All' || (coach === 'none' ? !c.coachId : c.coachId === coach)) &&
      (!needle || c.name.toLowerCase().includes(needle) || c.campus.toLowerCase().includes(needle) || c.city.toLowerCase().includes(needle)) &&
      fitsAll({ connected: lastContact(contactBy[c.id] ?? []).reached, next: toMs(c.nextContactOn), started: toMs(c.famStartedOn), agreement: toMs(c.agreementSignedOn), added: toMs(c.createdAt) }, dates),
  );
  const get: Record<string, (c: (typeof churches)[number]) => string | number | null> = {
    church: (c) => `${c.name} ${c.campus}`,
    status: (c) => CHURCH_STATUSES.indexOf(c.status),
    coach: (c) => (c.coachId ? staffName[c.coachId] : ''),
    families: (c) => famCount[c.id] || 0,
    advocates: (c) => advocateCount[c.id] || 0,
    next: (c) => c.nextContactOn,
    last: (c) => lastContact(contactBy[c.id] ?? []).reached,
  };
  const rows = sortRows(scoped.filter((c) => status === 'All' || c.status === status), get[sort.by] ?? get.church, sort.dir);

  return (
    <>
      <PageHeader title="Churches" sub="Every church from first conversation to an active Family Advocacy Ministry. This is the real list: what you add or change here is saved for the whole team.">
        <button className="btn-primary" onClick={() => setAdding(true)}>Add a church</button>
      </PageHeader>

      <div className="no-scrollbar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0 md:grid md:grid-cols-3 lg:grid-cols-9">
        {CHURCH_STATUSES.map((s) => (
          <button key={s} onClick={() => setStatus(status === s ? 'All' : s)} aria-pressed={status === s} className={`w-[6.75rem] shrink-0 rounded-xl border px-3 py-2 text-left active:scale-[0.97] md:w-auto md:rounded-lg ${status === s ? 'border-brand bg-brand-light' : 'border-line bg-white hover:border-brand'}`}>
            <div className="num font-display text-3xl leading-none">{churches.filter((c) => c.status === s).length}</div>
            <div className="mt-1 text-xs font-semibold leading-tight text-ink-soft">{s}</div>
          </button>
        ))}
      </div>

      <Panel>
        <FilterBar
          className="grid items-end gap-3 border-b border-line p-4 sm:grid-cols-[1fr_1fr_auto]"
          search={
            <div>
              <label htmlFor="lc-q" className="label">Search</label>
              <input id="lc-q" className="field" placeholder="Church, campus or city" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
          }
        >
          {view === 'table' && <SortChip options={[{ col: 'church', label: 'Church name' }, { col: 'status', label: 'Status' }, { col: 'next', label: 'Next contact' }, { col: 'last', label: 'Last connected' }, { col: 'families', label: 'Families served' }, { col: 'coach', label: 'FAM coach' }]} sort={sort} onSort={setSort} />}
          <SelectFilter id="lc-coach" label="FAM coach" value={coach} off="All" onChange={setCoach} options={[{ value: 'All', label: 'All coaches' }, ...staff.map((s) => ({ value: s.id, label: s.name })), { value: 'none', label: 'No coach yet' }]} />
          <div className="flex shrink-0 items-end gap-2">
            <DateFilter
              fields={[{ key: 'connected', label: 'Last connected' }, { key: 'next', label: 'Next contact', kind: 'ahead' }, { key: 'started', label: 'FAM start date' }, { key: 'agreement', label: 'Agreement signed' }, { key: 'added', label: 'Added to the hub' }]}
              value={dates}
              onChange={setDates}
            />
            <ViewSwitch view={view} onChange={setView} />
          </div>
        </FilterBar>
        {view === 'board' ? (
          <div className="p-4">
            <p className="mb-3 hidden text-xs text-ink-soft lg:block">Drag a church to another column to change its status, or click its name to open it.</p>
            <Board
              columns={CHURCH_STATUSES}
              items={sortRows(scoped, (c) => `${c.name} ${c.campus}`, 1)}
              columnOf={(c) => c.status}
              idOf={(c) => c.id}
              onMove={(c, to) => updateChurch(c.id, { status: to as ChurchStatus })}
              tone={(col) => { const t = statusTone(col as ChurchStatus); return t === 'good' ? 'bg-good' : t === 'brand' ? 'bg-brand' : t === 'warn' ? 'bg-warn' : t === 'alert' ? 'bg-alert' : 'bg-ink-faint'; }}
              card={(c) => (
                <>
                  <div><ChurchLink id={c.id}>{c.name}</ChurchLink>{c.campus && <span className="text-ink-soft"> · {c.campus}</span>}</div>
                  <div className="mt-0.5 truncate text-xs text-ink-soft">{[c.city, c.coachId ? staffName[c.coachId] : 'No coach yet'].filter(Boolean).join(' · ')}</div>
                  {(famCount[c.id] || advocateCount[c.id]) && <div className="num mt-0.5 text-xs text-ink-soft">{famCount[c.id] ? `${famCount[c.id]} families` : ''}{famCount[c.id] && advocateCount[c.id] ? ' · ' : ''}{advocateCount[c.id] ? `${advocateCount[c.id]} advocates` : ''}</div>}
                </>
              )}
            />
          </div>
        ) : (
        <>
        {/* Phones: one row per church; the whole row opens it. */}
        <ul className="divide-y divide-line md:hidden" data-private>
          {rows.map((c) => {
            const lc = lastContact(contactBy[c.id] ?? []);
            const stale = !QUIET.includes(c.status) && (lc.reached === null || daysSince(lc.reached) >= 28);
            const counts = [famCount[c.id] ? `${famCount[c.id]} ${famCount[c.id] === 1 ? 'family' : 'families'}` : '', advocateCount[c.id] ? `${advocateCount[c.id]} ${advocateCount[c.id] === 1 ? 'advocate' : 'advocates'}` : ''].filter(Boolean).join(' · ');
            return (
              <li key={c.id}>
                <Link href={`/live/churches/${c.id}`} className="press flex items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[15px] font-semibold">{c.name}{c.campus && <span className="font-normal text-ink-soft"> · {c.campus}</span>}</div>
                    <div className="truncate text-xs text-ink-soft">{[c.city, c.coachId ? staffName[c.coachId] : 'No coach yet', counts].filter(Boolean).join(' · ')}</div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                      <Badge tone={statusTone(c.status)}>{c.status}</Badge>
                      {c.nextContactOn && <span className={`text-xs ${overdue(c.nextContactOn) ? 'font-semibold text-warn' : 'text-ink-soft'}`}>Next contact {day(c.nextContactOn)}</span>}
                      {!c.nextContactOn && <span className={`text-xs ${stale ? 'font-semibold text-warn' : 'text-ink-soft'}`}>{lc.reached ? `Connected ${ago(lc.reached)}` : 'Never connected'}</span>}
                    </div>
                  </div>
                  <RowArrow />
                </Link>
              </li>
            );
          })}
          {rows.length === 0 && <li className="px-4 py-10 text-center text-sm text-ink-soft">{churches.length === 0 ? 'No churches yet. Add the first one.' : 'No churches match those filters.'}</li>}
        </ul>
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full">
            <thead className="border-b border-line bg-paper">
              <tr>
                <SortTh col="church" label="Church" sort={sort} onSort={setSort} />
                <SortTh col="status" label="Status" sort={sort} onSort={setSort} />
                <SortTh col="coach" label="FAM coach" sort={sort} onSort={setSort} />
                <SortTh col="families" label="Families" sort={sort} onSort={setSort} right />
                <SortTh col="advocates" label="Advocates" sort={sort} onSort={setSort} right />
                <SortTh col="next" label="Next contact" sort={sort} onSort={setSort} />
                <SortTh col="last" label="Last connected" sort={sort} onSort={setSort} />
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => {
                const lc = lastContact(contactBy[c.id] ?? []);
                const stale = !QUIET.includes(c.status) && (lc.reached === null || daysSince(lc.reached) >= 28);
                return (
                  <tr key={c.id} onClick={() => router.push(`/live/churches/${c.id}`)} className="cursor-pointer border-b border-line last:border-0 hover:bg-brand-light/50">
                    <td className="td"><div><ChurchLink id={c.id}>{c.name}</ChurchLink>{c.campus && <span className="font-normal text-ink-soft"> · {c.campus}</span>}</div><div className="text-xs text-ink-soft">{c.city}</div></td>
                    <td className="td"><Badge tone={statusTone(c.status)}>{c.status}</Badge></td>
                    <td className="td">{c.coachId ? staffName[c.coachId] : <span className="text-ink-faint">None yet</span>}{c.coachPriority === 'Low' && <span className="ml-2"><Badge>Low</Badge></span>}</td>
                    <td className="td num text-right">{famCount[c.id] || '–'}</td>
                    <td className="td num text-right">{advocateCount[c.id] || '–'}</td>
                    <td className={`td ${overdue(c.nextContactOn) ? 'font-semibold text-warn' : 'text-ink-soft'}`}>{c.nextContactOn ? day(c.nextContactOn) : '–'}</td>
                    <td className={`td ${stale ? 'font-semibold text-warn' : 'text-ink-soft'}`}>{lc.reached ? ago(lc.reached) : 'Never'}</td>
                  </tr>
                );
              })}
              {rows.length === 0 && (
                <tr><td colSpan={7} className="td py-10 text-center text-ink-soft">
                  {churches.length === 0 ? 'No churches yet. Add the first one, or import the church spreadsheet when the importer is ready.' : 'No churches match those filters.'}
                </td></tr>
              )}
            </tbody>
          </table>
        </div>
        </>
        )}
        <div className="border-t border-line px-4 py-2 text-xs text-ink-soft"><span className="num font-semibold text-ink">{num(view === 'board' ? scoped.length : rows.length)}</span> {(view === 'board' ? scoped.length : rows.length) === 1 ? 'church' : 'churches'}</div>
      </Panel>

      <Sheet tall open={adding} onClose={() => setAdding(false)} title="Add a church">
        {adding && <AddChurch onDone={(id) => { setAdding(false); if (id) router.push(`/live/churches/${id}`); }} />}
      </Sheet>

    </>
  );
}

function AddChurch({ onDone }: { onDone: (id: string | null) => void }) {
  const { staff, addChurch } = useLive();
  const [f, setF] = useState({ name: '', campus: '', street: '', city: '', state: 'FL', zip: '', county: '', website: '' });
  const [status, setStatus] = useState<ChurchStatus>('Potential Prospect');
  const [coachId, setCoachId] = useState('');
  const [coachName, setCoachName] = useState('');
  const [busy, setBusy] = useState(false);
  const field = (k: keyof typeof f) => ({ value: f[k], onChange: (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value }) });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const id = await addChurch({ ...f, status, coachId: coachId && coachId !== 'new' ? coachId : null, coachName: coachId === 'new' ? coachName : undefined });
    setBusy(false);
    if (id) onDone(id);
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div><label htmlFor="ac-name" className="label">Church name</label><input id="ac-name" className="field" required {...field('name')} /></div>
      <div><label htmlFor="ac-campus" className="label">Campus (if it has more than one)</label><input id="ac-campus" className="field" {...field('campus')} /></div>
      <div>
        <label htmlFor="ac-status" className="label">Status</label>
        <select id="ac-status" className="field" value={status} onChange={(e) => setStatus(e.target.value as ChurchStatus)}>
          {CHURCH_STATUSES.map((s) => <option key={s}>{s}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor="ac-coach" className="label">FAM coach</label>
        <select id="ac-coach" className="field" value={coachId} onChange={(e) => setCoachId(e.target.value)}>
          <option value="">None yet</option>
          {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          <option value="new">Someone new…</option>
        </select>
        {coachId === 'new' && <input aria-label="New coach's name" className="field mt-2" placeholder="Coach's full name" required value={coachName} onChange={(e) => setCoachName(e.target.value)} />}
      </div>
      <fieldset className="rounded-md border border-line p-3">
        <legend className="px-1 text-xs font-semibold uppercase tracking-wide text-ink-soft">Address</legend>
        <div className="grid grid-cols-6 gap-2">
          <div className="col-span-6"><label htmlFor="ac-st" className="label">Street</label><input id="ac-st" className="field" {...field('street')} /></div>
          <div className="col-span-3"><label htmlFor="ac-ci" className="label">City</label><input id="ac-ci" className="field" {...field('city')} /></div>
          <div className="col-span-1"><label htmlFor="ac-sa" className="label">State</label><input id="ac-sa" className="field" {...field('state')} /></div>
          <div className="col-span-2"><label htmlFor="ac-zi" className="label">Zip</label><input id="ac-zi" className="field" {...field('zip')} /></div>
          <div className="col-span-6"><label htmlFor="ac-co" className="label">County</label><input id="ac-co" className="field" {...field('county')} /></div>
        </div>
      </fieldset>
      <div><label htmlFor="ac-web" className="label">Website</label><input id="ac-web" className="field" placeholder="https://" {...field('website')} /></div>
      <button type="submit" disabled={busy || !f.name.trim()} className="btn-primary w-full">{busy ? 'Saving…' : 'Add this church'}</button>
    </form>
  );
}
