'use client';

import { useEffect, useMemo, useState } from 'react';
import { FamilyLink, PersonLink } from '@/components/live/links';
import { PsPersonHistoryView, PsSwitch } from '@/components/live/PromiseServes';
import { SortTh, sortRows, type SortState } from '@/components/live/sort';
import { PageHeader, RowArrow } from '@/components/live/Header';
import { Sheet } from '@/components/live/Sheet';
import { Badge, Pager, Panel } from '@/components/ui';
import { useSticky } from '@/lib/live/sticky';
import { fetchAllPs, personHistory, psDate, usePsShown, type PsPersonHistory } from '@/lib/live/ps';
import { supabaseBrowser } from '@/lib/supabase';
import { num } from '@/lib/util';

// The Promise Serves archive: everyone from Promise Serves, whether or not they are
// in the hub yet, and its Care Communities. Read only.

interface PsPerson {
  id: string;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  city: string | null;
  contact_type: string | null;
  created_at: string | null;
  person_id: string | null;
}
interface PsLink {
  person_ps_id: string;
  org_ps_id: string;
  label: string;
}
interface PsOrg {
  id: string;
  name: string;
  campus?: string | null;
  family_id?: string | null;
}
interface PsTeam {
  id: string;
  name: string | null;
  stage: string | null;
  family_ps_id: string | null;
  church_ps_id: string | null;
  created_at: string | null;
  started_on: string | null;
  ended_on: string | null;
}
interface PsMember {
  person_ps_id: string;
  team_ps_id: string;
  label: string;
}

interface PsSame {
  a: string;
  b: string;
  same: boolean;
}

interface Row {
  id: string;
  /** Every Promise Serves record taken to be this person. */
  ids: string[];
  /** Records with the same name that may be this person too, still to decide. */
  maybe: Row[];
  name: string;
  email: string;
  city: string;
  labels: string[];
  churches: string[];
  since: string;
  personId: string | null;
  teams: number;
}

const TABS = ['People', 'Care Communities'] as const;
const PAGE = 50;

export default function PromiseServesPage() {
  const [shown, setShown] = usePsShown();
  const [data, setData] = useState<{ people: PsPerson[]; links: PsLink[]; churches: PsOrg[]; families: PsOrg[]; teams: PsTeam[]; members: PsMember[]; same: PsSame[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [tab, setTab] = useSticky<(typeof TABS)[number]>('ps.tab', 'People');
  const [q, setQ] = useSticky('ps.q', '');
  const [label, setLabel] = useSticky('ps.label', '');
  const [inHub, setInHub] = useSticky<'' | 'yes' | 'no' | 'maybe'>('ps.inHub', '');
  const [sort, setSort] = useSticky<SortState>('ps.sort', { by: 'name', dir: 1 });
  const [page, setPage] = useSticky('ps.page', 0);
  const [open, setOpen] = useState<Row | null>(null);
  const [history, setHistory] = useState<PsPersonHistory | null>(null);

  useEffect(() => {
    if (!shown || data) return;
    Promise.all([
      fetchAllPs<PsPerson>('ps_people', 'id, first_name, last_name, email, city, contact_type, created_at, person_id'),
      fetchAllPs<PsLink>('ps_links', 'person_ps_id, org_ps_id, label'),
      fetchAllPs<PsOrg>('ps_churches', 'id, name, campus'),
      fetchAllPs<PsOrg>('ps_families', 'id, name, family_id'),
      fetchAllPs<PsTeam>('ps_teams', 'id, name, stage, family_ps_id, church_ps_id, created_at, started_on, ended_on'),
      fetchAllPs<PsMember>('ps_team_members', 'person_ps_id, team_ps_id, label'),
      fetchAllPs<PsSame>('ps_same', 'a, b, same').catch(() => [] as PsSame[]),
    ])
      .then(([people, links, churches, families, teams, members, same]) => setData({ people, links, churches, families, teams, members, same }))
      .catch((e: Error) => setError(e.message));
  }, [shown, data]);

  // One row per person. Promise Serves often kept one person as several records (one
  // per role or family): records with the same name are one person when their emails
  // don't disagree, or when someone said so. Otherwise they are offered as "maybe".
  const rows = useMemo<Row[]>(() => {
    if (!data) return [];
    const church = new Map(data.churches.map((c) => [c.id, c.campus ? `${c.name} (${c.campus})` : c.name]));
    const byPerson = new Map<string, PsLink[]>();
    for (const l of data.links) byPerson.set(l.person_ps_id, [...(byPerson.get(l.person_ps_id) ?? []), l]);
    const teamCount = new Map<string, number>();
    for (const m of data.members) teamCount.set(m.person_ps_id, (teamCount.get(m.person_ps_id) ?? 0) + 1);
    const decided = new Map(data.same.map((x) => [`${x.a}|${x.b}`, x.same]));
    const pair = (x: string, y: string) => decided.get(x < y ? `${x}|${y}` : `${y}|${x}`);

    const parent = new Map<string, string>();
    const find = (x: string): string => {
      const p = parent.get(x) ?? x;
      if (p === x) return x;
      const r = find(p);
      parent.set(x, r);
      return r;
    };
    const join = (x: string, y: string) => parent.set(find(x), find(y));
    const fullName = (p: PsPerson) => [p.first_name, p.last_name].filter(Boolean).join(' ').trim();
    const byName = new Map<string, PsPerson[]>();
    for (const p of data.people) {
      const n = fullName(p).toLowerCase();
      if (n) byName.set(n, [...(byName.get(n) ?? []), p]);
    }
    for (const group of byName.values()) {
      if (group.length < 2 || group.length > 5) continue; // a name shared by many is a placeholder, not one person
      const emails = new Set(group.map((p) => p.email).filter(Boolean));
      for (let i = 0; i < group.length; i++)
        for (let j = i + 1; j < group.length; j++) {
          const said = pair(group[i].id, group[j].id);
          const sameHub = !!group[i].person_id && group[i].person_id === group[j].person_id;
          if (said === true || sameHub || (said === undefined && emails.size <= 1)) join(group[i].id, group[j].id);
        }
    }
    const members = new Map<string, PsPerson[]>();
    for (const p of data.people) members.set(find(p.id), [...(members.get(find(p.id)) ?? []), p]);

    const out = [...members.values()].map((ps): Row => {
      const links = ps.flatMap((p) => byPerson.get(p.id) ?? []);
      const first = [...ps].sort((a, b) => (a.created_at ?? '').localeCompare(b.created_at ?? ''))[0];
      return {
        id: first.id,
        ids: ps.map((p) => p.id),
        maybe: [],
        name: fullName(first) || '(no name)',
        email: ps.map((p) => p.email).find(Boolean) ?? '',
        city: ps.map((p) => p.city).find(Boolean) ?? '',
        labels: [...new Set([...ps.map((p) => p.contact_type), ...links.map((l) => l.label)].filter((x): x is string => !!x))],
        churches: [...new Set(links.map((l) => church.get(l.org_ps_id)).filter((x): x is string => !!x))],
        since: first.created_at ?? '',
        personId: ps.map((p) => p.person_id).find(Boolean) ?? null,
        teams: ps.reduce((n, p) => n + (teamCount.get(p.id) ?? 0), 0),
      };
    });
    // Same name, not joined, and not marked as different people: offer them.
    const rowsByName = new Map<string, Row[]>();
    for (const r of out) {
      const n = r.name.toLowerCase();
      if (n !== '(no name)') rowsByName.set(n, [...(rowsByName.get(n) ?? []), r]);
    }
    for (const group of rowsByName.values()) {
      if (group.length < 2 || group.length > 5) continue;
      for (const r of group) r.maybe = group.filter((o) => o !== r && !r.ids.some((x) => o.ids.some((y) => pair(x, y) === false)));
    }
    return out;
  }, [data]);

  async function decide(ids: string[], same: boolean) {
    const sb = supabaseBrowser();
    if (!sb || !data) return;
    setBusy(true);
    const { error: e } = await sb.rpc('ps_mark_same', { ids, is_same: same });
    setBusy(false);
    if (e) return setError(e.message);
    const added: PsSame[] = [];
    for (const x of ids) for (const y of ids) if (x < y) added.push({ a: x, b: y, same });
    const key = (p: PsSame) => `${p.a}|${p.b}`;
    const fresh = new Set(added.map(key));
    setData({ ...data, same: [...data.same.filter((p) => !fresh.has(key(p))), ...added] });
    setOpen(null);
  }

  // A link from a church page opens that person.
  useEffect(() => {
    const want = new URLSearchParams(window.location.search).get('p');
    if (want && rows.length) {
      const r = rows.find((x) => x.ids.includes(want));
      if (r) {
        setTab('People');
        setOpen(r);
      }
    }
  }, [rows, setTab]);

  useEffect(() => {
    if (!open) return setHistory(null);
    let live = true;
    setHistory(null);
    personHistory(open.ids).then((h) => live && setHistory(h)).catch((e: Error) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [open]);

  const labels = useMemo(() => {
    const n = new Map<string, number>();
    for (const r of rows) for (const l of r.labels) n.set(l, (n.get(l) ?? 0) + 1);
    return [...n.entries()].sort((a, b) => b[1] - a[1]);
  }, [rows]);

  const shownRows = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const list = rows.filter(
      (r) =>
        (!label || r.labels.includes(label)) &&
        (!inHub || (inHub === 'maybe' ? r.maybe.length > 0 : (inHub === 'yes') === !!r.personId)) &&
        words.every((w) => `${r.name} ${r.email} ${r.city} ${r.churches.join(' ')}`.toLowerCase().includes(w)),
    );
    const get = (r: Row) => (sort.by === 'name' ? r.name : sort.by === 'church' ? r.churches[0] : sort.by === 'since' ? r.since : sort.by === 'teams' ? r.teams : r.city);
    return sortRows(list, get, sort.dir);
  }, [rows, q, label, inHub, sort]);
  const pages = Math.ceil(shownRows.length / PAGE);
  const at = Math.min(page, Math.max(0, pages - 1));

  const teams = useMemo(() => {
    if (!data) return [];
    const church = new Map(data.churches.map((c) => [c.id, c.name]));
    const fam = new Map(data.families.map((f) => [f.id, f]));
    const size = new Map<string, number>();
    for (const m of data.members) size.set(m.team_ps_id, (size.get(m.team_ps_id) ?? 0) + 1);
    return [...data.teams]
      .map((t) => ({ ...t, church: t.church_ps_id ? church.get(t.church_ps_id) ?? '' : '', familyId: t.family_ps_id ? fam.get(t.family_ps_id)?.family_id ?? null : null, size: size.get(t.id) ?? 0 }))
      .sort((a, b) => (b.started_on ?? b.created_at ?? '').localeCompare(a.started_on ?? a.created_at ?? ''));
  }, [data]);

  if (!shown) {
    return (
      <>
        <PageHeader title="Promise Serves" sub="C127's history from Promise Serves, kept apart from the hub's own records." />
        <Panel>
          <div className="flex items-center justify-between p-4 text-sm">
            <span>Promise Serves history is hidden for you. Nothing from it shows anywhere in the hub.</span>
            <PsSwitch shown={false} onChange={setShown} />
          </div>
        </Panel>
      </>
    );
  }

  const inHubCount = rows.filter((r) => r.personId).length;
  return (
    <>
      <PageHeader title="Promise Serves" sub="C127's history from Promise Serves, kept apart from the hub's own records. Read only. It also shows on person, family and church pages.">
        <PsSwitch shown onChange={setShown} />
      </PageHeader>
      {error && <p className="mb-3 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">Could not load the archive: {error}</p>}
      {!data && !error && <p className="text-sm text-ink-soft">Loading the archive…</p>}
      {data && !data.people.length && <Panel><p className="p-4 text-sm text-ink-soft">The archive is empty. It fills when the Promise Serves export is loaded with scripts/promise-serves.mjs.</p></Panel>}
      {data && data.people.length > 0 && (
        <>
          <div className="mb-3 flex flex-wrap gap-2" role="tablist">
            {TABS.map((t) => (
              <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`rounded-full px-3 py-1 text-sm font-semibold ${tab === t ? 'bg-ink text-white' : 'bg-white text-ink-soft ring-1 ring-line'}`}>
                {t === 'People' ? `People (${num(rows.length)})` : `Care Communities (${num(teams.length)})`}
              </button>
            ))}
          </div>

          {tab === 'People' && (
            <Panel>
              <div className="grid gap-2 p-4 sm:flex sm:flex-wrap sm:items-end">
                <input aria-label="Search" inputMode="search" className="field sm:max-w-xs" placeholder="Search name, email, city, church" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} />
                <select aria-label="Role" className="field sm:max-w-xs" value={label} onChange={(e) => { setLabel(e.target.value); setPage(0); }}>
                  <option value="">Any role</option>
                  {labels.map(([l, n]) => <option key={l} value={l}>{l} ({num(n)})</option>)}
                </select>
                <select aria-label="In the hub" className="field sm:max-w-[14rem]" value={inHub} onChange={(e) => { setInHub(e.target.value as '' | 'yes' | 'no' | 'maybe'); setPage(0); }}>
                  <option value="">In the hub or not</option>
                  <option value="yes">Already in the hub ({num(inHubCount)})</option>
                  <option value="no">Not in the hub ({num(rows.length - inHubCount)})</option>
                  <option value="maybe">Maybe the same as another ({num(rows.filter((r) => r.maybe.length).length)})</option>
                </select>
                <span className="text-sm text-ink-soft sm:ml-auto">{num(shownRows.length)} shown</span>
              </div>
              <ul className="divide-y divide-line border-t border-line md:hidden" data-private>
                {shownRows.slice(at * PAGE, at * PAGE + PAGE).map((r) => (
                  <li key={r.id}>
                    <button type="button" className="press flex w-full items-center gap-3 px-4 py-3 text-left" onClick={() => setOpen(r)}>
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold">
                          {r.name}
                          {r.maybe.length > 0 && <span className="ml-1.5"><Badge tone="warn">Same as another?</Badge></span>}
                        </span>
                        <span className="block truncate text-sm text-ink-soft">{[r.labels.slice(0, 2).join(', '), r.churches[0]].filter(Boolean).join(' · ') || 'No role or church'}</span>
                        <span className="block text-xs text-ink-faint">{[psDate(r.since) && `Since ${psDate(r.since)}`, r.teams ? `${r.teams} Care ${r.teams === 1 ? 'Community' : 'Communities'}` : ''].filter(Boolean).join(' · ')}</span>
                      </span>
                      {r.personId ? <Badge tone="brand">In the hub</Badge> : <Badge tone="gray">Not yet</Badge>}
                      <RowArrow />
                    </button>
                  </li>
                ))}
                {!shownRows.length && <li className="px-4 py-6 text-center text-sm text-ink-soft">Nobody matches.</li>}
              </ul>
              <div className="hidden overflow-x-auto md:block" data-private>
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr>
                      <SortTh col="name" label="Name" sort={sort} onSort={setSort} />
                      <th className="th">Roles</th>
                      <SortTh col="church" label="Church" sort={sort} onSort={setSort} />
                      <SortTh col="teams" label="Care Communities" sort={sort} onSort={setSort} right />
                      <SortTh col="since" label="In PS since" sort={sort} onSort={setSort} />
                      <th className="th">In the hub</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shownRows.slice(at * PAGE, at * PAGE + PAGE).map((r) => (
                      <tr key={r.id} className="cursor-pointer border-t border-line hover:bg-paper" onClick={() => setOpen(r)}>
                        <td className="td font-semibold">
                          {r.name}
                          {r.ids.length > 1 && <span className="ml-1 text-xs font-normal text-ink-soft">({r.ids.length} PS records)</span>}
                          {r.maybe.length > 0 && <span className="ml-1"><Badge tone="warn">Same as another?</Badge></span>}
                        </td>
                        <td className="td text-ink-soft">{r.labels.slice(0, 3).join(', ')}{r.labels.length > 3 ? '…' : ''}</td>
                        <td className="td">{r.churches.slice(0, 2).join(', ')}{r.churches.length > 2 ? '…' : ''}</td>
                        <td className="td text-right num">{r.teams || ''}</td>
                        <td className="td text-ink-soft">{psDate(r.since)}</td>
                        <td className="td">{r.personId ? <PersonLink id={r.personId}>Open</PersonLink> : <Badge tone="gray">Not yet</Badge>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pager page={at} pages={pages} onPage={setPage} />
            </Panel>
          )}

          {tab === 'Care Communities' && (
            <Panel>
              <ul className="divide-y divide-line md:hidden" data-private>
                {teams.map((t) => (
                  <li key={t.id} className="px-4 py-3">
                    <p className="font-semibold">{t.familyId ? <FamilyLink id={t.familyId}>{t.name ?? 'Care Community'}</FamilyLink> : (t.name ?? 'Care Community')}</p>
                    <p className="text-sm text-ink-soft">{[t.stage, t.church, `${t.size} ${t.size === 1 ? 'person' : 'people'}`].filter(Boolean).join(' · ')}</p>
                    <p className="text-xs text-ink-faint">{[psDate(t.started_on ?? t.created_at) && `Started ${psDate(t.started_on ?? t.created_at)}`, psDate(t.ended_on) && `ended ${psDate(t.ended_on)}`].filter(Boolean).join(', ')}</p>
                  </li>
                ))}
              </ul>
              <div className="hidden overflow-x-auto md:block" data-private>
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr>
                      <th className="th">Care Community</th>
                      <th className="th">Stage</th>
                      <th className="th">Church</th>
                      <th className="th text-right">People</th>
                      <th className="th">Started</th>
                      <th className="th">Ended</th>
                    </tr>
                  </thead>
                  <tbody>
                    {teams.map((t) => (
                      <tr key={t.id} className="border-t border-line">
                        <td className="td font-semibold">{t.familyId ? <FamilyLink id={t.familyId}>{t.name ?? 'Care Community'}</FamilyLink> : (t.name ?? 'Care Community')}</td>
                        <td className="td">{t.stage}</td>
                        <td className="td">{t.church}</td>
                        <td className="td text-right num">{t.size}</td>
                        <td className="td text-ink-soft">{psDate(t.started_on ?? t.created_at)}</td>
                        <td className="td text-ink-soft">{psDate(t.ended_on)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>
          )}
        </>
      )}

      <Sheet open={!!open} onClose={() => setOpen(null)} title={open?.name ?? ''} tall privateTitle>
        {open && (
          <div className="space-y-4 text-sm" data-private>
            <div className="text-xs text-ink-soft">
              {open.email}
              {open.city ? ` · ${open.city}` : ''}
            </div>
            {open.personId ? (
              <p>In the hub: <PersonLink id={open.personId}>open their page</PersonLink></p>
            ) : (
              <p className="text-ink-soft">Not in the hub. Only Promise Serves has a record of them.</p>
            )}
            {open.ids.length > 1 && <p className="text-xs text-ink-soft">Joined from {open.ids.length} Promise Serves records with the same name.</p>}
            {open.maybe.length > 0 && (
              <div className="rounded-md bg-amber-50 p-3">
                <p className="font-semibold">Is this the same person as…</p>
                <ul className="mt-2 space-y-2">
                  {open.maybe.map((m) => (
                    <li key={m.id} className="rounded border border-amber-200 bg-white p-2">
                      <div>{m.name} <span className="text-xs text-ink-soft">· {m.email || 'no email'}{m.city ? ` · ${m.city}` : ''}</span></div>
                      <div className="text-xs text-ink-soft">{m.labels.slice(0, 4).join(', ')}{m.churches.length ? ` · ${m.churches.slice(0, 2).join(', ')}` : ''}</div>
                      <div className="mt-1 flex flex-wrap gap-2">
                        <button type="button" className="btn-primary py-1 text-xs" disabled={busy} onClick={() => decide([...open.ids, ...m.ids], true)}>Same person</button>
                        <button type="button" className="btn-ghost py-1 text-xs" disabled={busy} onClick={() => decide([...open.ids, ...m.ids], false)}>Different people</button>
                      </div>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-xs text-ink-soft">This only changes how the archive groups them. The hub's own records don't change.</p>
              </div>
            )}
            {history ? <PsPersonHistoryView h={history} /> : <p className="text-ink-soft">Loading…</p>}
          </div>
        )}
      </Sheet>
    </>
  );
}
