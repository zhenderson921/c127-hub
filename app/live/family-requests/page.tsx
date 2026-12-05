'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { FamilyLink, PersonLink } from '@/components/live/links';
import { PageHeader } from '@/components/live/Header';
import { Badge, Panel } from '@/components/ui';
import { useLive } from '@/lib/live/store';
import type { CareStatus, ChildRelationship, HomeType } from '@/lib/live/types';
import { supabaseBrowser } from '@/lib/supabase';

// Answers to the public "Get Connected" form (/connect). Nothing reaches the family list
// until someone here adds the answer as a new family or ties it to a family already there.

interface Request {
  id: string;
  created_at: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  spouse_first_name: string | null;
  spouse_last_name: string | null;
  spouse_email: string | null;
  spouse_phone: string | null;
  street: string;
  unit: string | null;
  city: string;
  state: string;
  zip: string;
  birthdate: string | null;
  family_kinds: string[];
  church_id: string | null;
  church_text: string | null;
  role: string | null;
  county: string | null;
  people_count: number | null;
  household: Record<string, string>[];
  children_count: string | null;
  children_text: string | null;
  heard_from: string | null;
  support: string[];
  profession: string | null;
  spouse_profession: string | null;
  began: string | null;
  placements: string | null;
  favorite_meal: string | null;
  prayer: string | null;
  other: string | null;
  status: 'New' | 'Added' | 'Linked' | 'Not needed';
  family_id: string | null;
}

const KIND_TO_TYPE: Record<string, HomeType> = {
  'Foster Family': 'Foster',
  'Relative/Kinship caregiver': 'Kinship',
  'Kinship/Relative Caregiver': 'Kinship',
  'Adoptive Family': 'Adoptive',
  'Non-Relative Caregiver': 'Non-relative',
};
const personLine = (h: Record<string, string>) => [h.name, h.birth_year && `born ${h.birth_year}`, h.gender, h.relationship].filter(Boolean).join(', ');
const REL_TO_CHILD: Record<string, ChildRelationship> = { Bio: 'Biological', Foster: 'Foster', Adoptive: 'Adopted', Kinship: 'Kinship', Guardian: 'Guardianship' };
const STATUSES = ['New', 'Added', 'Linked', 'Not needed'] as const;
const fmt = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

function notesFor(r: Request): string {
  const line = (label: string, v: string | null | undefined) => (v && v.trim() ? `${label}: ${v.trim()}` : '');
  return [
    `From the Get Connected form, ${fmt(r.created_at)}.`,
    line('Family', r.family_kinds.join(', ')),
    line('Role', r.role),
    line('People at home', r.people_count == null ? r.children_count : String(r.people_count)),
    ...r.household.map((h, i) => line(`Person ${i + 1}`, personLine(h))),
    line('Children', r.children_text),
    line('Support wanted', r.support.join('; ')),
    line('Heard about C127', r.heard_from),
    line('Began fostering or adopted', r.began),
    line('Placements', r.placements),
    line('Profession', r.profession),
    line('Spouse’s profession', r.spouse_profession),
    line('Birthdate', r.birthdate),
    line('Favorite family meal', r.favorite_meal),
    line('Anything else', r.other),
  ].filter(Boolean).join('\n');
}

export default function FamilyRequestsPage() {
  const { families, people, churches, addFamily, addChild } = useLive();
  const [rows, setRows] = useState<Request[] | null>(null);
  const [error, setError] = useState('');
  const [show, setShow] = useState<(typeof STATUSES)[number] | 'All'>('New');
  const [open, setOpen] = useState<string | null>(null);

  const load = useCallback(async () => {
    const sb = supabaseBrowser();
    if (!sb) return;
    const { data, error: err } = await sb.from('family_requests').select('*').order('created_at', { ascending: false });
    if (err) setError(err.message);
    else setRows(data as Request[]);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const byEmail = useMemo(() => new Map(people.filter((p) => p.email).map((p) => [p.email.toLowerCase(), p])), [people]);
  const churchName = (id: string | null) => churches.find((c) => c.id === id)?.name ?? '';

  async function mark(r: Request, patch: Partial<Pick<Request, 'status' | 'family_id'>>) {
    const sb = supabaseBrowser();
    if (!sb) return false;
    const { data: user } = await sb.auth.getUser();
    const { error: err } = await sb.from('family_requests').update({ ...patch, handled_by: user.user?.id ?? null, handled_at: new Date().toISOString() }).eq('id', r.id);
    if (err) { setError(err.message); return false; }
    await load();
    return true;
  }

  async function addAsFamily(r: Request) {
    const adults = [
      { firstName: r.first_name, lastName: r.last_name, email: r.email, phone: r.phone, relationship: 'Caregiver' as const },
      ...(r.spouse_first_name ? [{ firstName: r.spouse_first_name, lastName: r.spouse_last_name || r.last_name, email: r.spouse_email ?? '', phone: r.spouse_phone ?? '', relationship: 'Caregiver' as const }] : []),
    ];
    const homeTypes = [...new Set(r.family_kinds.map((k) => KIND_TO_TYPE[k]).filter(Boolean))];
    const wantsCare = r.support.some((s) => s.toLowerCase().includes('care community'));
    const id = await addFamily({
      name: `${r.last_name} family`,
      adults,
      homeTypes,
      familyStatus: 'Active',
      careStatus: (wantsCare ? 'Care Requested' : 'Community & Prayer') as CareStatus,
      street: r.street,
      unit: r.unit ?? '',
      city: r.city,
      county: r.county ?? '',
      state: r.state,
      zip: r.zip,
      homeChurchId: r.church_id,
      homeChurchText: r.church_id ? '' : (r.church_text ?? ''),
      prayerRequest: r.prayer ?? '',
      notes: notesFor(r),
    });
    if (!id) return;
    // Home members born in the last 18 years (or with no year) come in as the family's children;
    // anyone older stays in the notes.
    const thisYear = new Date().getFullYear();
    for (const h of r.household) {
      const year = /^\d{4}$/.test(h.birth_year ?? '') ? Number(h.birth_year) : null;
      if (year !== null && thisYear - year >= 18) continue;
      await addChild({ familyId: id, firstName: (h.name ?? '').trim(), birthYear: year, relationship: REL_TO_CHILD[h.relationship ?? ''] ?? 'Unknown' });
    }
    await mark(r, { status: 'Added', family_id: id });
  }

  const list = (rows ?? []).filter((r) => show === 'All' || r.status === show);
  const counts = Object.fromEntries(STATUSES.map((s) => [s, (rows ?? []).filter((r) => r.status === s).length]));

  return (
    <div className="space-y-4">
      <PageHeader title="Family requests" sub="Families who filled in the Get Connected form. Add each one as a new family, or tie it to a family already in the hub." />
      <div className="space-y-2 lg:flex lg:flex-wrap lg:items-center lg:gap-2 lg:space-y-0">
        <div className="no-scrollbar -mx-4 flex max-w-[100vw] gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0 lg:flex-wrap">
          {(['New', 'Added', 'Linked', 'Not needed', 'All'] as const).map((s) => (
            <button key={s} onClick={() => setShow(s)} aria-pressed={show === s} className={`shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-semibold lg:rounded-md lg:px-3 ${show === s ? 'border-brand bg-brand text-white' : 'border-line bg-white hover:border-brand'}`}>
              {s}{s !== 'All' ? ` ${counts[s] ?? 0}` : ''}
            </button>
          ))}
        </div>
        <span className="block text-sm text-ink-soft lg:ml-auto lg:inline">The form: <Link href="/connect" target="_blank" className="break-all font-semibold text-brand-dark underline">{typeof window !== 'undefined' ? `${window.location.origin}/connect` : '/connect'}</Link></span>
      </div>
      {error && <p role="alert" className="rounded-md border border-warn bg-warn-light/60 px-3 py-2 text-sm">{error}</p>}
      {rows === null ? (
        <p className="text-sm text-ink-soft">Loading…</p>
      ) : list.length === 0 ? (
        <Panel><p className="p-4 text-sm text-ink-soft">{show === 'New' ? 'No new requests.' : 'Nothing here.'}</p></Panel>
      ) : (
        <ul className="space-y-3" data-private>
          {list.map((r) => {
            const known = byEmail.get(r.email.toLowerCase()) ?? (r.spouse_email ? byEmail.get(r.spouse_email.toLowerCase()) : undefined);
            return (
              <li key={r.id} className="rounded-lg border border-line bg-white">
                <button className="press flex w-full flex-wrap items-center gap-2 p-4 text-left" onClick={() => setOpen(open === r.id ? null : r.id)} aria-expanded={open === r.id}>
                  <span className="font-semibold">{r.first_name} {r.last_name}{r.spouse_first_name ? ` & ${r.spouse_first_name}` : ''}</span>
                  {r.family_kinds.map((k) => <Badge key={k} tone="gray">{k}</Badge>)}
                  {r.status !== 'New' && <Badge tone={r.status === 'Not needed' ? 'gray' : 'good'}>{r.status}</Badge>}
                  <span className="ml-auto text-xs text-ink-soft">{fmt(r.created_at)} · {r.city}</span>
                </button>
                {open === r.id && <RequestDetail r={r} known={known ? { id: known.id } : null} churchName={churchName(r.church_id)} families={families} onAdd={() => addAsFamily(r)} onLink={(familyId) => mark(r, { status: 'Linked', family_id: familyId })} onSkip={() => mark(r, { status: r.status === 'Not needed' ? 'New' : 'Not needed' })} />}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function RequestDetail({ r, known, churchName, families, onAdd, onLink, onSkip }: {
  r: Request;
  known: { id: string } | null;
  churchName: string;
  families: { id: string; name: string; city: string }[];
  onAdd: () => Promise<void>;
  onLink: (familyId: string) => Promise<boolean>;
  onSkip: () => Promise<boolean>;
}) {
  const [busy, setBusy] = useState(false);
  const [linking, setLinking] = useState(false);
  const [q, setQ] = useState(r.last_name);
  const matches = families.filter((f) => f.name.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 8);
  const row = (label: string, v: React.ReactNode) => (v ? <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-2 py-1.5 sm:grid-cols-[11rem_minmax(0,1fr)] sm:py-1"><dt className="text-ink-soft">{label}</dt><dd className="whitespace-pre-line">{v}</dd></div> : null);
  const run = async (fn: () => Promise<unknown>) => { setBusy(true); await fn(); setBusy(false); };
  return (
    <div className="border-t border-line p-4 text-sm">
      {known && <p className="mb-3 rounded-md border border-warn bg-warn-light/60 px-3 py-2">Someone with this email is already in the hub: <PersonLink id={known.id}>open their record</PersonLink>. Check whether their family is already here before adding a new one.</p>}
      <dl className="divide-y divide-line">
        {row('Email', r.email)}
        {row('Phone', r.phone)}
        {row('Spouse', [r.spouse_first_name, r.spouse_last_name].filter(Boolean).join(' '))}
        {row('Spouse contact', [r.spouse_email, r.spouse_phone].filter(Boolean).join(' · '))}
        {row('Address', [r.street, r.unit, `${r.city}, ${r.state} ${r.zip}`, r.county ? `${r.county} County` : ''].filter(Boolean).join(', '))}
        {row('Church', churchName || r.church_text)}
        {row('Role', r.role)}
        {row('People at home', r.people_count == null ? r.children_count : String(r.people_count))}
        {row('Each person', r.household.length ? <ul className="list-disc pl-4">{r.household.map((h, i) => <li key={i}>{personLine(h)}</li>)}</ul> : null)}
        {row('Children', r.children_text)}
        {row('Support wanted', r.support.length ? <ul className="list-disc pl-4">{r.support.map((s) => <li key={s}>{s}</li>)}</ul> : null)}
        {row('Heard about C127', r.heard_from)}
        {row('Began', r.began)}
        {row('Placements', r.placements)}
        {row('Profession', r.profession)}
        {row('Spouse’s profession', r.spouse_profession)}
        {row('Birthdate', r.birthdate)}
        {row('Favorite meal', r.favorite_meal)}
        {row('Pray for', r.prayer)}
        {row('Anything else', r.other)}
      </dl>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {r.family_id ? (
          <span className="font-semibold">{r.status === 'Added' ? 'Added as' : 'Tied to'} <FamilyLink id={r.family_id}>this family</FamilyLink></span>
        ) : r.status === 'New' ? (
          <>
            <button className="btn-primary" disabled={busy} onClick={() => run(onAdd)}>Add as a new family</button>
            <button className="btn-ghost" disabled={busy} onClick={() => setLinking(!linking)}>Already in the hub</button>
            <button className="btn-ghost" disabled={busy} onClick={() => run(onSkip)}>Not needed</button>
          </>
        ) : (
          <button className="btn-ghost" disabled={busy} onClick={() => run(onSkip)}>Move back to New</button>
        )}
      </div>
      {linking && !r.family_id && (
        <div className="mt-3 rounded-md border border-line p-3">
          <label htmlFor={`fr-q-${r.id}`} className="label">Find the family</label>
          <input id={`fr-q-${r.id}`} className="field" value={q} onChange={(e) => setQ(e.target.value)} />
          <ul className="mt-2 divide-y divide-line">
            {matches.map((f) => (
              <li key={f.id} className="flex items-center justify-between gap-2 py-1.5">
                <span>{f.name}{f.city ? <span className="text-ink-soft"> · {f.city}</span> : null}</span>
                <button className="btn-ghost py-1 text-xs" disabled={busy} onClick={() => run(() => onLink(f.id))}>This one</button>
              </li>
            ))}
            {!matches.length && <li className="py-1.5 text-ink-soft">No family by that name.</li>}
          </ul>
        </div>
      )}
      <p className="mt-3 text-xs text-ink-soft">Adding makes the family with its adults, children under 18, address, church, home types and care status, and puts the rest of the answers in the family&rsquo;s notes and prayer request.</p>
    </div>
  );
}
