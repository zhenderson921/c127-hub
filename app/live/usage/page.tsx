'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { SortTh, sortRows, type SortState } from '@/components/live/sort';
import { PageHeader } from '@/components/live/Header';
import { Badge, Panel } from '@/components/ui';
import { useSticky } from '@/lib/live/sticky';
import { useLive } from '@/lib/live/store';
import { supabaseBrowser } from '@/lib/supabase';
import { ago, fmtDateLong, num } from '@/lib/util';

// Who has been in the Live tool, which pages and buttons they use, and where
// they hit an error. Only the builder sees this page, and the database sends
// these rows to nobody else. What is and is not recorded: lib/live/track.ts.

interface Line {
  id: number;
  at: number;
  userId: string;
  who: string;
  session: string;
  kind: 'visit' | 'page' | 'click' | 'search' | 'change' | 'error';
  page: string;
  recordId: string;
  label: string;
  detail: string;
  screen: string;
}

const PAGES: Record<string, string> = {
  '/live/people': 'People', '/live/people/[id]': 'A person', '/live/families': 'Families', '/live/families/[id]': 'A family',
  '/live/churches': 'Churches', '/live/churches/[id]': 'A church', '/live/experience': 'Experience follow-up', '/live/review': 'Data check',
  '/live/users': 'Users', '/live/history': 'History', '/live/account': 'Your account', '/live/feedback': 'Feedback', '/live/usage': 'Usage',
};
// Pages only the builder can open are not something the team could be using.
const TEAM_PAGES = Object.keys(PAGES).filter((p) => p !== '/live/feedback' && p !== '/live/usage');
const pageName = (p: string) => PAGES[p] ?? p;
const KIND: Record<Line['kind'], string> = { visit: 'Opened the hub', page: 'Opened a page', click: 'Clicked', search: 'Searched', change: 'Changed a filter or field', error: 'Hit an error' };
const RANGES = [7, 30, 90] as const;
const TABS = ['People', 'Pages', 'Buttons and filters', 'Errors', 'Everything'] as const;
const day = (t: number) => new Date(t).toLocaleDateString('en-CA');
const time = (t: number) => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

export default function UsagePage() {
  const { profile } = useLive();
  const [days, setDays] = useSticky<number>('usage.days', 30);
  const [tab, setTab] = useSticky<(typeof TABS)[number]>('usage.tab', 'People');
  const [person, setPerson] = useSticky('usage.person', 'all');
  const [hideMe, setHideMe] = useSticky('usage.hideMe', true);
  const [sort, setSort] = useSticky<SortState>('usage.sort', { by: 'last', dir: -1 });
  const [lines, setLines] = useState<Line[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [capped, setCapped] = useState(false);
  const builder = !!profile?.isBuilder;

  const load = useCallback(async () => {
    const sb = supabaseBrowser();
    if (!sb || !builder) return;
    setLoading(true);
    setError('');
    const since = new Date(Date.now() - days * 86_400_000).toISOString();
    const all: Line[] = [];
    const STEP = 1000;
    const MAX = 20_000;
    for (let from = 0; from < MAX; from += STEP) {
      const { data, error: err } = await sb.from('activity').select('*').gte('at', since).order('id', { ascending: false }).range(from, from + STEP - 1);
      if (err) {
        setError(`Could not load the usage: ${err.message}`);
        break;
      }
      for (const r of data ?? []) all.push({ id: r.id, at: new Date(r.at).getTime(), userId: r.user_id ?? '', who: r.user_name ?? 'Someone', session: r.session ?? '', kind: r.kind, page: r.page ?? '', recordId: r.record_id ?? '', label: r.label ?? '', detail: r.detail ?? '', screen: r.screen ?? '' });
      if ((data ?? []).length < STEP) break;
    }
    setCapped(all.length >= MAX);
    setLines(all);
    setLoading(false);
  }, [days, builder]);
  useEffect(() => {
    load();
  }, [load]);

  const everyone = useMemo(() => [...new Map(lines.map((l) => [l.userId, l.who])).entries()].sort((a, b) => a[1].localeCompare(b[1])), [lines]);
  const shown = useMemo(() => lines.filter((l) => (!hideMe || l.userId !== profile?.id) && (person === 'all' || l.userId === person)), [lines, hideMe, person, profile?.id]);

  const byPerson = useMemo(() => {
    const m = new Map<string, { id: string; who: string; last: number; days: Set<string>; sessions: Set<string>; pages: number; clicks: number; searches: number; errors: number; phone: boolean; top: Map<string, number> }>();
    for (const l of shown) {
      const p = m.get(l.userId) ?? { id: l.userId, who: l.who, last: 0, days: new Set(), sessions: new Set(), pages: 0, clicks: 0, searches: 0, errors: 0, phone: false, top: new Map() };
      p.last = Math.max(p.last, l.at);
      p.days.add(day(l.at));
      p.sessions.add(l.session);
      if (l.kind === 'page') {
        p.pages += 1;
        p.top.set(l.page, (p.top.get(l.page) ?? 0) + 1);
      }
      if (l.kind === 'click' || l.kind === 'change') p.clicks += 1;
      if (l.kind === 'search') p.searches += 1;
      if (l.kind === 'error') p.errors += 1;
      if (Number(l.screen.split(' ')[0]) < 700) p.phone = true;
      m.set(l.userId, p);
    }
    return [...m.values()];
  }, [shown]);

  const byPage = useMemo(() => {
    const m = new Map<string, { page: string; opens: number; people: Set<string>; last: number; actions: number; errors: number }>();
    for (const l of shown) {
      if (!l.page) continue;
      const p = m.get(l.page) ?? { page: l.page, opens: 0, people: new Set(), last: 0, actions: 0, errors: 0 };
      if (l.kind === 'page') {
        p.opens += 1;
        p.people.add(l.userId);
        p.last = Math.max(p.last, l.at);
      }
      if (l.kind === 'click' || l.kind === 'change' || l.kind === 'search') p.actions += 1;
      if (l.kind === 'error') p.errors += 1;
      m.set(l.page, p);
    }
    return [...m.values()];
  }, [shown]);
  const unused = TEAM_PAGES.filter((p) => !byPage.some((x) => x.page === p && x.opens > 0));

  const byAction = useMemo(() => {
    const m = new Map<string, { key: string; kind: Line['kind']; label: string; page: string; times: number; people: Set<string>; last: number }>();
    for (const l of shown) {
      if (l.kind !== 'click' && l.kind !== 'change' && l.kind !== 'search') continue;
      const key = `${l.kind}|${l.page}|${l.label}`;
      const a = m.get(key) ?? { key, kind: l.kind, label: l.label, page: l.page, times: 0, people: new Set(), last: 0 };
      a.times += 1;
      a.people.add(l.userId);
      a.last = Math.max(a.last, l.at);
      m.set(key, a);
    }
    return [...m.values()];
  }, [shown]);
  const errors = shown.filter((l) => l.kind === 'error');

  if (!builder) {
    return (
      <div className="mx-auto mt-16 max-w-md rounded-lg border border-line bg-white p-6 text-center">
        <h1 className="font-display text-3xl tracking-wide">Not available</h1>
        <p className="mt-2 text-sm text-ink-soft">This page is for the person building the hub.</p>
      </div>
    );
  }

  const counts: Record<(typeof TABS)[number], number> = { People: byPerson.length, Pages: byPage.filter((p) => p.opens > 0).length, 'Buttons and filters': byAction.length, Errors: errors.length, Everything: shown.length };
  const th = (col: string, label: string) => <SortTh col={col} label={label} sort={sort} onSort={setSort} />;
  const empty = (cols: number, text: string) => <tr><td colSpan={cols} className="td py-10 text-center text-ink-soft">{loading ? 'Loading…' : text}</td></tr>;

  return (
    <>
      <PageHeader title="Usage" sub="Who has been in the Live tool, what they open and use, and where they hit an error. It starts from the day this page was added. Only you see it. Nothing anyone typed is kept." />
      {error && <div role="alert" className="mb-4 rounded-md border border-alert/20 bg-alert-light px-4 py-2 text-sm text-alert">{error}</div>}

      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div className="flex gap-1.5" role="group" aria-label="How far back">
          {RANGES.map((d) => (
            <button key={d} aria-pressed={days === d} onClick={() => setDays(d)} className={`rounded-full border px-3 py-1 text-xs font-semibold ${days === d ? 'border-brand bg-brand text-white' : 'border-line bg-white text-ink-soft hover:border-brand'}`}>Last {d} days</button>
          ))}
        </div>
        <select aria-label="Whose usage" className="field w-auto" value={person} onChange={(e) => setPerson(e.target.value)}>
          <option value="all">Everyone</option>
          {everyone.map(([id, who]) => <option key={id} value={id}>{who}</option>)}
        </select>
        <label className="flex items-center gap-2 text-sm text-ink-soft"><input type="checkbox" checked={hideMe} onChange={(e) => setHideMe(e.target.checked)} /> Leave out my own</label>
        <button className="btn-ghost py-1" onClick={load} disabled={loading}>{loading ? 'Loading…' : 'Refresh'}</button>
      </div>
      {capped && <p className="mb-3 text-xs text-warn">Showing the newest 20,000 lines. Choose a shorter range to see all of it.</p>}

      <div className="mb-4 flex flex-wrap gap-2" role="tablist">
        {TABS.map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => { setTab(t); setSort({ by: 'last', dir: -1 }); }} className={`rounded-lg border px-3 py-2 text-left ${tab === t ? 'border-brand bg-brand-light' : 'border-line bg-white hover:border-brand'}`}>
            <div className="num font-display text-3xl leading-none">{num(counts[t])}</div>
            <div className="mt-1 text-xs font-semibold text-ink-soft">{t}</div>
          </button>
        ))}
      </div>

      <Panel>
        <div className="overflow-x-auto">
          {tab === 'People' && (
            <table className="w-full">
              <thead className="border-b border-line bg-paper"><tr>{th('who', 'Person')}{th('last', 'Last in')}{th('days', 'Days in')}{th('sessions', 'Visits')}{th('pages', 'Pages opened')}{th('clicks', 'Buttons and filters')}{th('searches', 'Searches')}{th('errors', 'Errors')}<th className="th">Most opened</th></tr></thead>
              <tbody>
                {sortRows(byPerson, ({ who: (p) => p.who, last: (p) => p.last, days: (p) => p.days.size, sessions: (p) => p.sessions.size, pages: (p) => p.pages, clicks: (p) => p.clicks, searches: (p) => p.searches, errors: (p) => p.errors } as Record<string, (p: (typeof byPerson)[number]) => string | number>)[sort.by] ?? ((p) => p.last), sort.dir).map((p) => (
                  <tr key={p.id} className="border-b border-line last:border-0">
                    <td className="td whitespace-nowrap font-semibold">{p.who}{p.phone && <span className="ml-2"><Badge>Phone</Badge></span>}</td>
                    <td className="td whitespace-nowrap text-ink-soft" title={`${fmtDateLong(p.last)} ${time(p.last)}`}>{ago(p.last)}</td>
                    <td className="td num">{num(p.days.size)}</td>
                    <td className="td num">{num(p.sessions.size)}</td>
                    <td className="td num">{num(p.pages)}</td>
                    <td className="td num">{num(p.clicks)}</td>
                    <td className="td num">{num(p.searches)}</td>
                    <td className="td num">{p.errors ? <Badge tone="alert">{num(p.errors)}</Badge> : '0'}</td>
                    <td className="td text-ink-soft">{[...p.top].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([pg, n]) => `${pageName(pg)} (${n})`).join(', ') || '–'}</td>
                  </tr>
                ))}
                {byPerson.length === 0 && empty(9, 'Nobody has been in yet in this range.')}
              </tbody>
            </table>
          )}

          {tab === 'Pages' && (
            <>
              <table className="w-full">
                <thead className="border-b border-line bg-paper"><tr>{th('page', 'Page')}{th('opens', 'Times opened')}{th('people', 'People')}{th('actions', 'Things done there')}{th('errors', 'Errors')}{th('last', 'Last opened')}</tr></thead>
                <tbody>
                  {sortRows(byPage.filter((p) => p.opens > 0), ({ page: (p) => pageName(p.page), opens: (p) => p.opens, people: (p) => p.people.size, actions: (p) => p.actions, errors: (p) => p.errors, last: (p) => p.last } as Record<string, (p: (typeof byPage)[number]) => string | number>)[sort.by] ?? ((p) => p.opens), sort.dir).map((p) => (
                    <tr key={p.page} className="border-b border-line last:border-0">
                      <td className="td font-semibold">{pageName(p.page)}</td>
                      <td className="td num">{num(p.opens)}</td>
                      <td className="td num">{num(p.people.size)}</td>
                      <td className="td num">{num(p.actions)}</td>
                      <td className="td num">{p.errors ? <Badge tone="alert">{num(p.errors)}</Badge> : '0'}</td>
                      <td className="td whitespace-nowrap text-ink-soft">{ago(p.last)}</td>
                    </tr>
                  ))}
                  {byPage.every((p) => p.opens === 0) && empty(6, 'No pages opened yet in this range.')}
                </tbody>
              </table>
              {!loading && unused.length > 0 && <p className="border-t border-line px-4 py-3 text-sm text-ink-soft"><strong className="text-ink">Not opened in this range:</strong> {unused.map(pageName).join(', ')}</p>}
            </>
          )}

          {tab === 'Buttons and filters' && (
            <table className="w-full">
              <thead className="border-b border-line bg-paper"><tr>{th('label', 'What')}{th('kind', 'Kind')}{th('page', 'On')}{th('times', 'Times')}{th('people', 'People')}{th('last', 'Last used')}</tr></thead>
              <tbody>
                {sortRows(byAction, ({ label: (a) => a.label, kind: (a) => a.kind, page: (a) => pageName(a.page), times: (a) => a.times, people: (a) => a.people.size, last: (a) => a.last } as Record<string, (a: (typeof byAction)[number]) => string | number>)[sort.by] ?? ((a) => a.times), sort.dir).slice(0, 300).map((a) => (
                  <tr key={a.key} className="border-b border-line last:border-0">
                    <td className="td font-semibold">{a.label || '–'}</td>
                    <td className="td text-ink-soft">{KIND[a.kind]}</td>
                    <td className="td">{pageName(a.page)}</td>
                    <td className="td num">{num(a.times)}</td>
                    <td className="td num">{num(a.people.size)}</td>
                    <td className="td whitespace-nowrap text-ink-soft">{ago(a.last)}</td>
                  </tr>
                ))}
                {byAction.length === 0 && empty(6, 'Nothing clicked yet in this range.')}
              </tbody>
            </table>
          )}

          {(tab === 'Errors' || tab === 'Everything') && (
            <table className="w-full">
              <thead className="border-b border-line bg-paper"><tr><th className="th">When</th><th className="th">Who</th><th className="th">What</th><th className="th">On</th><th className="th">Detail</th></tr></thead>
              <tbody>
                {(tab === 'Errors' ? errors : shown).slice(0, 500).map((l) => (
                  <tr key={l.id} className="border-b border-line align-top last:border-0">
                    <td className="td whitespace-nowrap text-ink-soft" title={fmtDateLong(l.at)}>{ago(l.at)}, {time(l.at)}</td>
                    <td className="td whitespace-nowrap font-semibold">{l.who}</td>
                    <td className="td whitespace-nowrap">{l.kind === 'error' ? <Badge tone="alert">Error</Badge> : <span className="text-ink-soft">{KIND[l.kind]}</span>}</td>
                    <td className="td whitespace-nowrap">{pageName(l.page)}</td>
                    <td className="td">{[l.label, l.detail].filter(Boolean).join(': ') || '–'}</td>
                  </tr>
                ))}
                {(tab === 'Errors' ? errors : shown).length === 0 && empty(5, tab === 'Errors' ? 'No errors in this range.' : 'Nothing recorded yet in this range.')}
              </tbody>
            </table>
          )}
        </div>
        {tab === 'Everything' && shown.length > 500 && <div className="border-t border-line px-4 py-2 text-xs text-ink-soft">Showing the newest 500 of {num(shown.length)}.</div>}
      </Panel>
    </>
  );
}
