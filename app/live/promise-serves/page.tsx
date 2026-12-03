'use client';

import { useEffect, useMemo, useState } from 'react';
import { FamilyLink, PersonLink } from '@/components/live/links';
import { PsPersonHistoryView, PsSwitch } from '@/components/live/PromiseServes';
import { SortTh, sortRows, type SortState } from '@/components/live/sort';
import { Badge, Drawer, PageHeader, Pager, Panel } from '@/components/ui';
import { useSticky } from '@/lib/live/sticky';
import { fetchAllPs, personHistory, psDate, usePsShown, type PsPersonHistory } from '@/lib/live/ps';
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

interface Row {
  id: string;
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
  const [data, setData] = useState<{ people: PsPerson[]; links: PsLink[]; churches: PsOrg[]; families: PsOrg[]; teams: PsTeam[]; members: PsMember[] } | null>(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useSticky<(typeof TABS)[number]>('ps.tab', 'People');
  const [q, setQ] = useSticky('ps.q', '');
  const [label, setLabel] = useSticky('ps.label', '');
  const [inHub, setInHub] = useSticky<'' | 'yes' | 'no'>('ps.inHub', '');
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
    ])
      .then(([people, links, churches, families, teams, members]) => setData({ people, links, churches, families, teams, members }))
      .catch((e: Error) => setError(e.message));
  }, [shown, data]);

  const rows = useMemo<Row[]>(() => {
    if (!data) return [];
    const church = new Map(data.churches.map((c) => [c.id, c.campus ? `${c.name} (${c.campus})` : c.name]));
    const byPerson = new Map<string, PsLink[]>();
    for (const l of data.links) byPerson.set(l.person_ps_id, [...(byPerson.get(l.person_ps_id) ?? []), l]);
    const teamCount = new Map<string, number>();
    for (const m of data.members) teamCount.set(m.person_ps_id, (teamCount.get(m.person_ps_id) ?? 0) + 1);
    return data.people.map((p) => {
      const links = byPerson.get(p.id) ?? [];
      return {
        id: p.id,
        name: [p.first_name, p.last_name].filter(Boolean).join(' ') || '(no name)',
        email: p.email ?? '',
        city: p.city ?? '',
        labels: [...new Set([p.contact_type, ...links.map((l) => l.label)].filter((x): x is string => !!x))],
        churches: [...new Set(links.map((l) => church.get(l.org_ps_id)).filter((x): x is string => !!x))],
        since: p.created_at ?? '',
        personId: p.person_id,
        teams: teamCount.get(p.id) ?? 0,
      };
    });
  }, [data]);

  // A link from a church page opens that person.
  useEffect(() => {
    const want = new URLSearchParams(window.location.search).get('p');
    if (want && rows.length) {
      const r = rows.find((x) => x.id === want);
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
    personHistory([open.id]).then((h) => live && setHistory(h)).catch((e: Error) => live && setError(e.message));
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
        (!inHub || (inHub === 'yes') === !!r.personId) &&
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
              <div className="flex flex-wrap items-end gap-2 p-4">
                <input aria-label="Search" className="field max-w-xs" placeholder="Search name, email, city, church" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} />
                <select aria-label="Role" className="field max-w-xs" value={label} onChange={(e) => { setLabel(e.target.value); setPage(0); }}>
                  <option value="">Any role</option>
                  {labels.map(([l, n]) => <option key={l} value={l}>{l} ({num(n)})</option>)}
                </select>
                <select aria-label="In the hub" className="field max-w-[14rem]" value={inHub} onChange={(e) => { setInHub(e.target.value as '' | 'yes' | 'no'); setPage(0); }}>
                  <option value="">In the hub or not</option>
                  <option value="yes">Already in the hub ({num(inHubCount)})</option>
                  <option value="no">Not in the hub ({num(rows.length - inHubCount)})</option>
                </select>
                <span className="ml-auto text-sm text-ink-soft">{num(shownRows.length)} shown</span>
              </div>
              <div className="overflow-x-auto" data-private>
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
                        <td className="td font-semibold">{r.name}</td>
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
              <div className="overflow-x-auto" data-private>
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

      <Drawer open={!!open} onClose={() => setOpen(null)} title={open?.name ?? ''}>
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
            {history ? <PsPersonHistoryView h={history} /> : <p className="text-ink-soft">Loading…</p>}
          </div>
        )}
      </Drawer>
    </>
  );
}
