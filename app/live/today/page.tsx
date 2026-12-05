'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { lastContact } from '@/components/live/ContactLog';
import { ChurchLink, FamilyLink, PersonLink } from '@/components/live/links';
import { PageHeader, RowArrow } from '@/components/live/Header';
import { InstallHint } from '@/components/live/InstallHint';
import { Badge, Panel } from '@/components/ui';
import { buildGuests, isOpen, ms, reminderDue, todayIso, type Guest } from '@/lib/live/guests';
import { useLive } from '@/lib/live/store';
import { personName, type Interaction } from '@/lib/live/types';
import { ago, daysSince, fmtDateLong } from '@/lib/util';

const NUDGE_DAYS = 7;

function Section({ id, title, count, empty, children, action }: { id: string; title: string; count: number; empty: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    // Empty lists are left off a phone, where the numbers along the top already say there is nothing due.
    <div id={id} className={`min-w-0 scroll-mt-16 ${count ? '' : 'max-lg:hidden'}`}>
    <Panel title={`${title}${count ? ` · ${count}` : ''}`} action={action}>
      {count ? <ul className="divide-y divide-line" data-private>{children}</ul> : <p className="p-4 text-sm text-ink-soft">{empty}</p>}
    </Panel>
    </div>
  );
}

/** Where each person starts the day: their own follow-ups, reminders, and who is due a call. */
export default function TodayPage() {
  const live = useLive();
  const { staff, profile, churches, families, people, interactions, onboarding } = live;
  const meId = staff.find((s) => s.id === profile?.coachId || (!!s.email && s.email === profile?.email?.toLowerCase()) || s.name.toLowerCase() === (profile?.fullName ?? '').toLowerCase())?.id ?? '';
  const [who, setWho] = useState('');
  useEffect(() => {
    if (!who && meId) setWho(meId);
  }, [meId, who]);
  const today = todayIso();
  const now = Date.now();

  const guests = useMemo(() => buildGuests(live), [live]);
  const mine = (g: Guest) => g.tasks.filter((t) => t.f.staffId === who);

  const toDo = guests.filter((g) => mine(g).some((t) => t.f.stage === 'To do' && !t.f.remindOn)).sort((a, b) => a.answered - b.answered);
  const reminders = guests.filter((g) => reminderDue(mine(g)));
  // Reached out a week ago or more, and nothing heard or logged since: time for a short second note.
  const nudges = guests
    .filter((g) => {
      const t = mine(g);
      if (!t.length || !t.every((x) => !isOpen(x.f.stage) || x.f.stage === 'Reached out') || !t.some((x) => x.f.stage === 'Reached out')) return false;
      if (t.some((x) => x.f.remindOn)) return false;
      const last = g.contactsSince.reduce((m, i) => Math.max(m, ms(i.at)), 0);
      return last > 0 && daysSince(last, now) >= NUDGE_DAYS && !g.contactsSince.some((i) => i.reached && i.method !== 'Email' && i.method !== 'Text');
    })
    .sort((a, b) => a.answered - b.answered);

  const contactsBy = useMemo(() => {
    const by = { family: new Map<string, Interaction[]>(), church: new Map<string, Interaction[]>(), person: new Map<string, Interaction[]>() };
    for (const i of interactions) {
      if (i.familyId) by.family.set(i.familyId, [...(by.family.get(i.familyId) ?? []), i]);
      if (i.churchId) by.church.set(i.churchId, [...(by.church.get(i.churchId) ?? []), i]);
      if (i.personId) by.person.set(i.personId, [...(by.person.get(i.personId) ?? []), i]);
    }
    return by;
  }, [interactions]);

  const myChurches = churches.filter((c) => c.coachId === who);
  const churchesDue = myChurches.filter((c) => c.nextContactOn && c.nextContactOn <= today).sort((a, b) => a.nextContactOn.localeCompare(b.nextContactOn));
  const myChurchIds = new Set(myChurches.map((c) => c.id));
  const familiesDue = families
    .filter((f) => f.familyStatus !== 'Closed' && f.servingChurchId && myChurchIds.has(f.servingChurchId))
    .map((f) => ({ f, last: lastContact(contactsBy.family.get(f.id) ?? []).reached }))
    .filter(({ f, last }) => (f.nextContactOn && f.nextContactOn <= today) || last === null || daysSince(last, now) >= 30)
    .sort((a, b) => (a.last ?? 0) - (b.last ?? 0));
  const advocatesDue = people
    .filter((p) => p.ownerId === who)
    .map((p) => ({ p, ob: onboarding.find((o) => o.personId === p.id), last: lastContact(contactsBy.person.get(p.id) ?? []).reached }))
    .filter(({ ob, last }) => (ob?.nextContactOn && ob.nextContactOn <= today) || last === null || daysSince(last, now) >= 30)
    .sort((a, b) => (a.last ?? 0) - (b.last ?? 0));

  // On a phone the whole row opens the record, with an arrow at the end to say so.
  const row = 'press relative flex min-h-[3.25rem] items-center justify-between gap-3 px-4 py-2 text-sm';
  const arrow = <span className="lg:hidden"><RowArrow /></span>;
  const guestLink = (g: Guest) => `/live/experience?guest=${encodeURIComponent(g.key)}`;
  const guestRow = (g: Guest, extra?: React.ReactNode) => (
    <li key={g.key} className={row}>
      <div className="min-w-0 flex-1">
        <Link href={guestLink(g)} className="stretch-link font-semibold text-brand-deep underline decoration-brand/30 underline-offset-2">{g.name}</Link>
        <div className="truncate text-xs text-ink-soft">{g.tracks.join(', ')}{g.churchText ? ` · ${g.churchText}` : ''}</div>
      </div>
      <div className="relative z-10 shrink-0 text-right text-xs text-ink-soft">{extra ?? `Answered ${ago(g.answered)}`}</div>
      {arrow}
    </li>
  );
  const SHOW = 8;
  const more = (n: number, href: string) => (n > SHOW ? <li className="px-4 py-2 text-sm"><Link href={href} className="font-semibold text-brand-dark underline">See all {n}</Link></li> : null);

  return (
    <>
      <PageHeader subOnPhone title="Today" sub={`${fmtDateLong(now)}. Your follow-ups, reminders, and the people and churches due a call.`}>
        <div>
          <label htmlFor="td-who" className="label">Showing</label>
          <select id="td-who" className="field" value={who} onChange={(e) => setWho(e.target.value)}>
            <option value="">Pick a person</option>
            {staff.map((s) => <option key={s.id} value={s.id}>{s.id === meId ? `${s.name} (me)` : s.name}</option>)}
          </select>
        </div>
      </PageHeader>
      {!who ? (
        <Panel><p className="p-4 text-sm text-ink-soft">Pick whose day to show. Your own shows first once your sign-in is linked to a staff name on the Users page.</p></Panel>
      ) : (
        <>
        <InstallHint />
        {/* Phones: the day at a glance. Tap a number to jump to its list. */}
        <div className="no-scrollbar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4 lg:hidden">
          {[
            { id: 'td-reminders', label: 'Reminders due', n: reminders.length, warn: true },
            { id: 'td-start', label: 'To start', n: toDo.length, warn: true },
            { id: 'td-nudge', label: 'No reply yet', n: nudges.length },
            { id: 'td-churches', label: 'Churches due', n: churchesDue.length },
            { id: 'td-families', label: 'Families to check on', n: familiesDue.length },
            { id: 'td-advocates', label: 'Advocates to check on', n: advocatesDue.length },
          ].map((t) => (
            <button key={t.id} disabled={!t.n} onClick={() => document.getElementById(t.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })} className="w-[6.5rem] shrink-0 rounded-xl border border-line bg-white px-3 py-2 text-left active:scale-[0.97] disabled:opacity-60">
              <div className={`num font-display text-3xl leading-none ${t.n && t.warn ? 'text-warn' : t.n ? 'text-ink' : 'text-ink-faint'}`}>{t.n}</div>
              <div className="mt-1 text-xs font-semibold leading-tight text-ink-soft">{t.label}</div>
            </button>
          ))}
        </div>
        {reminders.length + toDo.length + nudges.length + churchesDue.length + familiesDue.length + advocatesDue.length === 0 && (
          <div className="rounded-xl border border-line bg-white p-6 text-center lg:hidden">
            <div className="font-display text-2xl tracking-wide">All caught up</div>
            <p className="mt-1 text-sm text-ink-soft">Nothing is due today. Nice work.</p>
          </div>
        )}
        <div className="grid gap-4 lg:grid-cols-2">
          <Section id="td-reminders" title="Reminders due" count={reminders.length} empty="No reminders due.">
            {reminders.slice(0, SHOW).map((g) => guestRow(g, <Badge tone="warn">Due {fmtDateLong(Math.min(...mine(g).filter((t) => t.f.remindOn).map((t) => ms(t.f.remindOn))))}</Badge>))}
            {more(reminders.length, '/live/experience')}
          </Section>
          <Section id="td-start" title="New follow-ups to start" count={toDo.length} empty="Nothing new to start. Nice work.">
            {toDo.slice(0, SHOW).map((g) => guestRow(g))}
            {more(toDo.length, '/live/experience')}
          </Section>
          <Section id="td-nudge" title={`No reply after ${NUDGE_DAYS} days`} count={nudges.length} empty="Nobody is waiting on a second note.">
            {nudges.slice(0, SHOW).map((g) => guestRow(g, <NudgeCopy g={g} />))}
            {more(nudges.length, '/live/experience')}
          </Section>
          <Section id="td-churches" title="Churches due a touchpoint" count={churchesDue.length} empty="No church has a next contact date that has come due.">
            {churchesDue.slice(0, SHOW).map((c) => (
              <li key={c.id} className={row}>
                <span className="min-w-0 flex-1"><ChurchLink stretch id={c.id}>{c.campus ? `${c.name} (${c.campus})` : c.name}</ChurchLink></span>
                <span className="shrink-0 text-xs text-ink-soft">Next contact {fmtDateLong(ms(c.nextContactOn))}</span>
                {arrow}
              </li>
            ))}
            {more(churchesDue.length, '/live/churches')}
          </Section>
          <Section id="td-families" title="Families at your churches to check on" count={familiesDue.length} empty="Every family at your churches has been reached in the last 30 days.">
            {familiesDue.slice(0, SHOW).map(({ f, last }) => (
              <li key={f.id} className={row}>
                <span className="min-w-0 flex-1"><FamilyLink stretch id={f.id}>{f.name}</FamilyLink></span>
                <span className="shrink-0 text-xs text-ink-soft">{last ? `Last reached ${ago(last)}` : 'Never reached'}</span>
                {arrow}
              </li>
            ))}
            {more(familiesDue.length, '/live/families')}
          </Section>
          <Section id="td-advocates" title="Advocates you coach to check on" count={advocatesDue.length} empty="Every advocate you coach has been reached in the last 30 days.">
            {advocatesDue.slice(0, SHOW).map(({ p, last }) => (
              <li key={p.id} className={row}>
                <span className="min-w-0 flex-1"><PersonLink stretch id={p.id}>{personName(p)}</PersonLink></span>
                <span className="shrink-0 text-xs text-ink-soft">{last ? `Last reached ${ago(last)}` : 'Never reached'}</span>
                {arrow}
              </li>
            ))}
            {more(advocatesDue.length, '/live/people')}
          </Section>
        </div>
        </>
      )}
    </>
  );
}

/** A short second note, ready to paste. */
function NudgeCopy({ g }: { g: Guest }) {
  const [done, setDone] = useState(false);
  const text = `Hi ${g.first || 'there'}, I wanted to follow up on my note from last week after your visit to the Vulnerable Child Experience. No pressure at all; I'd love to help with whatever next step fits. Just reply here, or let me know a good time to talk.`;
  return (
    <button className="rounded-full border border-line bg-white px-3 py-1.5 text-xs font-semibold hover:border-brand lg:px-2 lg:py-0.5" onClick={async () => { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1500); }}>
      {done ? 'Copied' : 'Copy a nudge'}
    </button>
  );
}
