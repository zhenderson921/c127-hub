'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { ContactLog } from '@/components/live/ContactLog';
import { PsPersonPanel } from '@/components/live/PromiseServes';
import { ChurchSelect } from '@/components/live/fields';
import { ChurchLink, FamilyLink, NotFound, PersonLink } from '@/components/live/links';
import { QuickActions } from '@/components/live/QuickActions';
import { Badge, Panel } from '@/components/ui';
import { churchLabel } from '@/lib/live/match';
import { useLive } from '@/lib/live/store';
import { ONBOARDING_STEPS, personName, type Onboarding, type OnboardingStep, type Person } from '@/lib/live/types';

export default function PersonPage() {
  const { id } = useParams<{ id: string }>();
  const { people } = useLive();
  const person = people.find((p) => p.id === id);
  if (!person) return <NotFound what="person" href="/live/people" list="People" />;
  return <PersonRecord key={person.id} p={person} />;
}

function PersonRecord({ p }: { p: Person }) {
  const { churches, families, people, members, roles, interactions, responses, visits, followUps, nextSteps, updatePerson } = useLive();
  const [form, setForm] = useState({ firstName: p.firstName, lastName: p.lastName, email: p.email, phone: p.phone, street: p.street, city: p.city, state: p.state, zip: p.zip, county: p.county, notes: p.notes });
  const churchById = new Map(churches.map((c) => [c.id, c]));
  const myFamilies = members.filter((m) => m.personId === p.id).map((m) => ({ m, f: families.find((f) => f.id === m.familyId) }));
  const myRoles = roles.filter((r) => r.personId === p.id);
  const log = interactions.filter((i) => i.personId === p.id);
  const home = p.homeChurchId ? churchById.get(p.homeChurchId) : undefined;
  const myResponses = responses.filter((r) => r.personId === p.id);
  const myVisits = visits.filter((v) => v.personId === p.id);
  const myFollowUps = followUps.filter((f) => f.personId === p.id);
  const trackOf = new Map(nextSteps.map((n) => [n.key, n.track]));
  const dayOf = (iso: string) => new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  const tags = [...new Set([...(myFamilies.length ? ['Family adult'] : []), ...myRoles.map((r) => r.role), ...(myResponses.length || myVisits.length ? ['Experience guest'] : [])])];

  // Each field saves when you click away from it, and only if it changed.
  const field = (k: keyof typeof form, label: string, extra: { type?: string; span?: string } = {}) => (
    <div className={extra.span ?? ''}>
      <label htmlFor={`pd-${k}`} className="label">{label}</label>
      <input
        id={`pd-${k}`}
        type={extra.type ?? 'text'}
        className="field"
        value={form[k]}
        onChange={(e) => setForm({ ...form, [k]: e.target.value })}
        onBlur={() => {
          if (form[k] === p[k]) return;
          if (k === 'firstName' && !form.firstName.trim()) return setForm({ ...form, firstName: p.firstName });
          updatePerson(p.id, { [k]: form[k] });
        }}
      />
    </div>
  );

  return (
    <>
      <div className="mb-5">
        <div className="text-xs font-semibold uppercase tracking-widest text-ink-soft">Person</div>
        <h1 className="break-words font-display text-4xl leading-none tracking-wide text-ink">{personName(p)}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {tags.length ? tags.map((t) => <Badge key={t} tone={t === 'Experience guest' ? 'gray' : t === 'Family adult' ? 'brand' : t === 'Advocate' || t === 'Point Person' ? 'good' : 'warn'}>{t}</Badge>) : <Badge>No tag yet</Badge>}
          {p.phone && <a className="btn-ghost hidden py-1 lg:inline-flex" href={`tel:${p.phone}`}>Call {p.phone}</a>}
          {p.email && <a className="btn-ghost hidden py-1 lg:inline-flex" href={`mailto:${p.email}`}>Email</a>}
        </div>
        <QuickActions phone={p.phone} email={p.email} address={p.street ? [p.street, p.city, [p.state, p.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ') : ''} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {/* On a phone both columns dissolve into one, so the contact log comes straight after who they are tied to. */}
        <div className="max-lg:contents lg:col-span-2 lg:space-y-4">
          <Panel title="Connections" className="max-lg:order-1">
            {myFamilies.length === 0 && myRoles.length === 0 && !home && <p className="p-4 text-sm text-ink-soft">Not linked to a family or a church yet.</p>}
            <ul className="divide-y divide-line">
              {myFamilies.map(({ m, f }) => {
                // The other adults in the same home, one click away.
                const others = members.filter((x) => x.familyId === m.familyId && x.personId !== p.id).map((x) => people.find((y) => y.id === x.personId)).filter((x): x is Person => !!x);
                const serving = f?.servingChurchId ? churchById.get(f.servingChurchId) : undefined;
                return (
                  <li key={m.familyId} className="px-4 py-3 text-sm">
                    <div>{m.relationship} in the <FamilyLink id={m.familyId}>{f?.name ?? 'family'}</FamilyLink>{m.isPrimary && <span className="text-ink-soft"> · main contact</span>}</div>
                    {others.length > 0 && <div className="mt-0.5 text-ink-soft">With {others.map((o, i) => <span key={o.id}>{i > 0 && ' and '}<PersonLink id={o.id}>{personName(o)}</PersonLink></span>)}</div>}
                    {serving && <div className="mt-0.5 text-ink-soft">Served by <ChurchLink id={serving.id}>{churchLabel(serving)}</ChurchLink></div>}
                  </li>
                );
              })}
              {myRoles.map((r) => {
                const c = r.churchId ? churchById.get(r.churchId) : undefined;
                return (
                  <li key={r.id} className="px-4 py-3 text-sm">
                    {r.role}{r.title ? `, ${r.title}` : ''}
                    {c ? <> at <ChurchLink id={c.id}>{churchLabel(c)}</ChurchLink></> : p.homeChurchText ? <> at &ldquo;{p.homeChurchText}&rdquo; <span className="text-warn">(to confirm on the Data check page)</span></> : null}
                    {r.status !== 'Active' && <span className="text-ink-soft"> · {r.status}</span>}
                  </li>
                );
              })}
              {home && <li className="px-4 py-3 text-sm">Attends <ChurchLink id={home.id}>{churchLabel(home)}</ChurchLink></li>}
            </ul>
          </Panel>

          {(myResponses.length > 0 || myVisits.length > 0) && (
            <Panel className="max-lg:order-3" title="The Experience" action={<Link className="text-xs font-semibold text-brand-dark underline" href="/live/experience">Open follow-ups</Link>}>
              <ul className="divide-y divide-line">
                {myResponses.map((r) => (
                  <li key={r.id} className="px-4 py-3 text-sm">
                    <div>Answered &ldquo;My Next Steps&rdquo; on {dayOf(r.submittedAt)}</div>
                    <div className="mt-1 flex flex-wrap gap-1">{[...new Set(r.nextSteps.map((k) => trackOf.get(k)).filter(Boolean))].map((t) => <Badge key={t} tone="brand">{t}</Badge>)}</div>
                    {r.comments && <p className="mt-1 text-ink-soft">{r.comments}</p>}
                  </li>
                ))}
                {myFollowUps.map((f) => (
                  <li key={f.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                    <Link className="underline decoration-line underline-offset-2 hover:text-brand-dark" href={`/live/experience?guest=${f.responseId ?? `task:${f.id}`}`}>Follow-up: {f.title}</Link>
                    <Badge tone={f.stage === 'To do' ? 'warn' : f.stage === 'Step taken' ? 'good' : 'gray'}>{f.stage}</Badge>
                  </li>
                ))}
                {myVisits.length > 0 && <li className="px-4 py-2.5 text-sm text-ink-soft">Visited the Center {myVisits.length === 1 ? `on ${dayOf(myVisits[0].visitedOn)}` : `${myVisits.length} times, most recently ${dayOf(myVisits.map((v) => v.visitedOn).sort().reverse()[0])}`}</li>}
              </ul>
            </Panel>
          )}

          <div className="empty:hidden max-lg:order-4"><AdvocatePanel p={p} /></div>

          <Panel title="Details" className="max-lg:order-5">
            <div className="grid grid-cols-6 gap-2 p-4">
              {field('firstName', 'First name', { span: 'col-span-3' })}
              {field('lastName', 'Last name', { span: 'col-span-3' })}
              {field('phone', 'Phone', { type: 'tel', span: 'col-span-3' })}
              {field('email', 'Email', { type: 'email', span: 'col-span-3' })}
              {field('street', 'Street', { span: 'col-span-6' })}
              {field('city', 'City', { span: 'col-span-3' })}
              {field('state', 'State', { span: 'col-span-1' })}
              {field('zip', 'Zip', { span: 'col-span-2' })}
              {field('county', 'County', { span: 'col-span-3' })}
              <div className="col-span-6 sm:col-span-3">
                <label htmlFor="pd-church" className="label">Home church (where they attend)</label>
                <ChurchSelect id="pd-church" value={p.homeChurchId} onChange={(homeChurchId) => updatePerson(p.id, { homeChurchId })} churches={churches} empty={p.homeChurchText ? `Not in the list: ${p.homeChurchText}` : 'None, or not in the list'} />
              </div>
              <div className="col-span-6">
                <label htmlFor="pd-notes" className="label">Notes</label>
                <textarea id="pd-notes" className="field" rows={3} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} onBlur={() => form.notes !== p.notes && updatePerson(p.id, { notes: form.notes })} />
              </div>
              <p className="col-span-6 text-xs text-ink-soft">Each field saves when you click or tap away from it.</p>
            </div>
          </Panel>
        </div>

        <div className="max-lg:contents">
          <Panel className="max-lg:order-2">
            <div className="px-4 pb-4 [&>div]:mt-4"><ContactLog about={{ personId: p.id }} entries={log} /></div>
          </Panel>
          <div className="empty:hidden max-lg:order-6 lg:mt-4"><PsPersonPanel personId={p.id} /></div>
        </div>
      </div>
    </>
  );
}

/** An advocate's coach, clinic and training dates, and the events they have been to. */
function AdvocatePanel({ p }: { p: Person }) {
  const { onboarding, staff, roles, updateOnboarding, updatePerson } = useLive();
  const ob = onboarding.find((o) => o.personId === p.id);
  const isAdvocate = roles.some((r) => r.personId === p.id && (r.role === 'Advocate' || r.role === 'Point Person'));
  const [details, setDetails] = useState(ob?.details ?? '');
  if (!ob && !isAdvocate && !p.events.length) return null;
  const date = (k: keyof Onboarding, label: string) => (
    <div>
      <label htmlFor={`ob-${k}`} className="label">{label}</label>
      <input id={`ob-${k}`} type="date" className="field" value={(ob?.[k] as string) ?? ''} onChange={(e) => updateOnboarding(p.id, { [k]: e.target.value })} />
    </div>
  );
  const check = (k: 'promoted' | 'mlsCall' | 'mlsPrayer', label: string) => (
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!ob?.[k]} onChange={(e) => updateOnboarding(p.id, { [k]: e.target.checked })} />{label}</label>
  );
  return (
    <Panel title="Advocate">
      <div className="grid grid-cols-2 gap-2 p-4">
        <div>
          <label htmlFor="ob-coach" className="label">FAM coach</label>
          <select id="ob-coach" className="field" value={p.ownerId ?? ''} onChange={(e) => updatePerson(p.id, { ownerId: e.target.value || null })}>
            <option value="">None yet</option>
            {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
        {ob ? (
          <>
            <div>
              <label htmlFor="ob-step" className="label">Where they are</label>
              <select id="ob-step" className="field" value={ob.step} onChange={(e) => updateOnboarding(p.id, { step: e.target.value as OnboardingStep })}>
                {ONBOARDING_STEPS.map((s) => <option key={s}>{s}</option>)}
              </select>
            </div>
            {date('preClinicCallOn', 'Pre-clinic call')}
            <div>
              {date('clinicCompletedOn', 'Clinic completed')}
              {ob.clinicNote && <p className="mt-0.5 text-xs text-ink-soft">The spreadsheet said: {ob.clinicNote}</p>}
            </div>
            {date('postClinicCallOn', 'Post-clinic call')}
            {date('famBasicsCompletedOn', 'FAM Basics completed')}
            {date('myfamTrainingOn', 'MyFAM training')}
            {date('nextContactOn', 'Next contact')}
            <div className="col-span-2 flex flex-wrap gap-x-5 gap-y-1 pt-1">
              {check('promoted', 'Promoted')}
              {check('mlsCall', 'MLS (Call)')}
              {check('mlsPrayer', 'MLS (Prayer)')}
            </div>
            <div className="col-span-2">
              <label htmlFor="ob-details" className="label">Advocate details</label>
              <textarea id="ob-details" className="field" rows={2} value={details} onChange={(e) => setDetails(e.target.value)} onBlur={() => details !== ob.details && updateOnboarding(p.id, { details })} />
            </div>
          </>
        ) : (
          <p className="col-span-2 text-sm text-ink-soft">Clinic and training dates appear once their church is matched on the Data check page.</p>
        )}
        {p.events.length > 0 && (
          <div className="col-span-2">
            <div className="label">Events they came to</div>
            <div className="flex flex-wrap gap-1.5">{p.events.map((e) => <Badge key={e} tone="brand">{e}</Badge>)}</div>
          </div>
        )}
      </div>
    </Panel>
  );
}
