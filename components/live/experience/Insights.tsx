'use client';

import { useMemo, useState } from 'react';
import { Bar, Panel } from '@/components/ui';
import { useLive } from '@/lib/live/store';
import { downloadCsv, num } from '@/lib/util';

const monthOf = (iso: string) => iso.slice(0, 7);
const monthName = (m: string) => new Date(`${m}-15T12:00:00`).toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
const shiftMonth = (m: string, by: number) => {
  const d = new Date(`${m}-15T12:00:00`);
  d.setMonth(d.getMonth() + by);
  return d.toISOString().slice(0, 7);
};

/** What guests told us, month by month and county by county, ready for grant reports. */
export function Insights() {
  const { responses, visits, people, churches, nextSteps } = useLive();
  const thisMonth = new Date().toISOString().slice(0, 7);
  const [from, setFrom] = useState(shiftMonth(thisMonth, -11));
  const [to, setTo] = useState(thisMonth);
  const personById = useMemo(() => new Map(people.map((p) => [p.id, p])), [people]);
  const churchById = useMemo(() => new Map(churches.map((c) => [c.id, c])), [churches]);
  const trackOf = useMemo(() => new Map(nextSteps.map((n) => [n.key, n.track])), [nextSteps]);

  const inRange = responses.filter((r) => monthOf(r.submittedAt) >= from && monthOf(r.submittedAt) <= to);
  const countyOf = (r: (typeof responses)[number]) => {
    const p = r.personId ? personById.get(r.personId) : undefined;
    const c = r.churchId ? churchById.get(r.churchId) : undefined;
    return (p?.county || c?.county || '').trim().replace(/ county$/i, '') || 'Unknown';
  };

  const months: string[] = [];
  for (let m = from; m <= to && months.length < 60; m = shiftMonth(m, 1)) months.push(m);
  const countyTotals = new Map<string, number>();
  for (const r of inRange) countyTotals.set(countyOf(r), (countyTotals.get(countyOf(r)) ?? 0) + 1);
  const counties = [...countyTotals].sort((a, b) => (a[0] === 'Unknown' ? 1 : b[0] === 'Unknown' ? -1 : b[1] - a[1])).map(([c]) => c);
  const cell = (m: string, c: string) => inRange.filter((r) => monthOf(r.submittedAt) === m && countyOf(r) === c).length;
  const visitsIn = (m: string) => visits.filter((v) => monthOf(v.visitedOn) === m).length;

  const trackCounts = new Map<string, number>();
  for (const r of inRange) for (const t of new Set(r.nextSteps.map((k) => trackOf.get(k)).filter(Boolean) as string[])) trackCounts.set(t, (trackCounts.get(t) ?? 0) + 1);
  const tracks = [...trackCounts].sort((a, b) => b[1] - a[1]);
  const likely = inRange.map((r) => r.likelyToInvite).filter((n): n is number => !!n);
  const avg = likely.length ? likely.reduce((s, n) => s + n, 0) / likely.length : 0;
  const words = new Map<string, number>();
  for (const r of inRange) {
    for (const w of r.wallWords.split(/[,;/\n]+|\band\b/i).map((x) => x.trim().toLowerCase().replace(/[.!"]/g, '')).filter((x) => x && x.length < 30)) words.set(w, (words.get(w) ?? 0) + 1);
  }
  const topWords = [...words].sort((a, b) => b[1] - a[1]).slice(0, 30);

  const exportCounts = () =>
    downloadCsv(`c127-experience-by-county-${from}-to-${to}.csv`, [
      ['Month', 'Center visits', 'Answers', ...counties],
      ...months.map((m) => [monthName(m), visitsIn(m), inRange.filter((r) => monthOf(r.submittedAt) === m).length, ...counties.map((c) => cell(m, c))]),
      ['Total', months.reduce((s, m) => s + visitsIn(m), 0), inRange.length, ...counties.map((c) => countyTotals.get(c) ?? 0)],
    ]);
  const exportList = () =>
    downloadCsv(`c127-experience-guests-${from}-to-${to}.csv`, [
      ['First name', 'Last name', 'Email', 'Phone', 'Church', 'Answered', 'Next steps'],
      ...inRange
        .filter((r) => r.email)
        .map((r) => [r.firstName, r.lastName, r.email, r.phone, (r.churchId && churchById.get(r.churchId)?.name) || r.homeChurchText, r.submittedAt.slice(0, 10), [...new Set(r.nextSteps.map((k) => trackOf.get(k)).filter(Boolean))].join('; ')]),
    ]);

  return (
    <div className="space-y-4">
      <Panel>
        <div className="flex flex-wrap items-end gap-3 p-4">
          <div><label htmlFor="in-from" className="label">From</label><input id="in-from" type="month" className="field" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} /></div>
          <div><label htmlFor="in-to" className="label">To</label><input id="in-to" type="month" className="field" value={to} min={from} onChange={(e) => e.target.value && setTo(e.target.value)} /></div>
          <div className="text-sm text-ink-soft"><span className="num font-semibold text-ink">{num(inRange.length)}</span> answers</div>
          <div className="ml-auto flex flex-wrap gap-2">
            <button className="btn-ghost" onClick={exportCounts}>Download counts by county</button>
            <button className="btn-ghost" onClick={exportList} title="Name, email, phone, church and next steps, for HubSpot or a newsletter list">Download guest list</button>
          </div>
        </div>
      </Panel>

      <Panel title="Answers by month and county">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="border-b border-line bg-paper">
              <tr>
                <th className="th">Month</th>
                <th className="th text-right">Center visits</th>
                <th className="th text-right">Answers</th>
                {counties.map((c) => <th key={c} className="th text-right">{c}</th>)}
              </tr>
            </thead>
            <tbody>
              {months.map((m) => (
                <tr key={m} className="border-b border-line last:border-0">
                  <td className="td">{monthName(m)}</td>
                  <td className="td num text-right">{visitsIn(m)}</td>
                  <td className="td num text-right font-semibold">{inRange.filter((r) => monthOf(r.submittedAt) === m).length}</td>
                  {counties.map((c) => <td key={c} className="td num text-right">{cell(m, c) || <span className="text-ink-faint">0</span>}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="border-t border-line px-4 py-2 text-xs text-ink-soft">County is the guest&rsquo;s own when the hub has it, otherwise their church&rsquo;s. &ldquo;Unknown&rdquo; means neither is recorded. The form does not ask for an address, so most guests are counted by their church.</p>
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="What guests ticked">
          <ul className="space-y-2 p-4 text-sm">
            {tracks.map(([t, n]) => (
              <li key={t}>
                <div className="flex justify-between"><span>{t}</span><span className="num text-ink-soft">{n} · {Math.round((n / Math.max(1, inRange.length)) * 100)}%</span></div>
                <Bar value={n} max={inRange.length} />
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="Likely to share the Experience">
          <div className="p-4 text-sm">
            <div className="font-display text-4xl tracking-wide">{avg ? avg.toFixed(1) : '–'}<span className="text-lg text-ink-soft"> of 5</span></div>
            <ul className="mt-3 space-y-1.5">
              {[5, 4, 3, 2, 1].map((n) => {
                const c = likely.filter((x) => x === n).length;
                return <li key={n} className="grid grid-cols-[1.5rem_minmax(0,1fr)_2.5rem] items-center gap-2"><span>{n}</span><Bar value={c} max={likely.length} /><span className="num text-right text-ink-soft">{c}</span></li>;
              })}
            </ul>
          </div>
        </Panel>
      </div>

      <Panel title="Words written on the wall">
        <div className="flex flex-wrap gap-1.5 p-4" data-private>
          {topWords.length ? topWords.map(([w, n]) => <span key={w} className="rounded-full bg-brand-light px-2.5 py-1 text-sm" style={{ fontSize: `${Math.min(1.4, 0.8 + n / 20)}rem` }}>{w} <span className="num text-xs text-ink-soft">{n}</span></span>) : <span className="text-sm text-ink-soft">No words in this range.</span>}
        </div>
      </Panel>
    </div>
  );
}
