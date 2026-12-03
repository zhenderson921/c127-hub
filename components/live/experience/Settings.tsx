'use client';

import { useEffect, useState } from 'react';
import { Badge, Panel } from '@/components/ui';
import { useLive } from '@/lib/live/store';
import { ROUTES, type NextStep, type Route, type Staff } from '@/lib/live/types';
import { trackTone } from './GuestDetail';

const FIELDS: { key: string; label: string; help: string; long?: boolean; type?: string }[] = [
  { key: 'foster_dates', label: 'Upcoming foster info sessions', help: 'One per line, e.g. "Tuesday, January 6, 6:30 pm on Zoom". Every fostering email lists these.', long: true },
  { key: 'foster_info_url', label: 'Info session sign-up link', help: 'Where guests register for a Family Partnerships info session.' },
  { key: 'foster_cc_email', label: 'Copy on fostering emails (optional)', help: 'For example the Family Partnerships contact.', type: 'email' },
  { key: 'foster_adopt_url', label: 'Fostering videos page', help: 'Linked as "on our website".' },
  { key: 'give_url', label: 'Giving link', help: 'Linked as "give here".' },
  { key: 'experience_url', label: 'Experience reservation link', help: 'Linked as "share the Vulnerable Child Experience".' },
  { key: 'prayer_points_url', label: 'This month’s prayer points (optional)', help: 'Linked in the prayer P.S. Leave empty to leave it out.' },
  { key: 'talk_url', label: 'Scheduling link for a call (optional)', help: 'For "not sure" guests. Without it, the email asks them to reply with a good time.' },
  { key: 'myfam_c127_url', label: 'Commission 127 MyFAM link', help: 'For volunteers with no church, or whose church has no FAM.' },
  { key: 'catch_up_before', label: 'Catch-up: answers before', help: 'Older answers get the one-time catch-up email and a Catch-up tag.', type: 'date' },
  { key: 'catch_up_count', label: 'Catch-up: "one of the first … people"', help: 'The number the catch-up email uses.' },
];

function SettingField({ f }: { f: (typeof FIELDS)[number] }) {
  const { settings, saveSetting } = useLive();
  const [value, setValue] = useState(settings[f.key] ?? '');
  const [saved, setSaved] = useState(false);
  const id = `set-${f.key}`;
  const commit = async () => {
    if (value.trim() === (settings[f.key] ?? '')) return;
    if (await saveSetting(f.key, value)) {
      setSaved(true);
      setTimeout(() => setSaved(false), 1500);
    }
  };
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="label">{f.label}</label>
        {saved && <span className="text-xs font-semibold text-good">Saved</span>}
      </div>
      {f.long ? (
        <textarea id={id} className="field" rows={3} value={value} onChange={(e) => setValue(e.target.value)} onBlur={commit} />
      ) : (
        <input id={id} type={f.type ?? 'text'} className="field" value={value} onChange={(e) => setValue(e.target.value)} onBlur={commit} />
      )}
      <p className="mt-0.5 text-xs text-ink-soft">{f.help}</p>
    </div>
  );
}

const ROUTE_HELP: Record<Route, string> = {
  'Church coach': 'The coach of the guest’s church when it has a FAM. Otherwise the fallback person, or the FAM queue.',
  'Named owner': 'The person you pick here. With nobody picked, a shared queue.',
  'Shared queue': 'The Belong queue, for whoever is in that day.',
  None: 'No follow-up is made.',
};

function StaffEmail({ s }: { s: Staff }) {
  const { updateStaff } = useLive();
  const [email, setEmail] = useState(s.email);
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] items-center gap-2 px-4 py-2">
      <label htmlFor={`se-${s.id}`} className="truncate text-sm font-semibold">{s.name}</label>
      <input id={`se-${s.id}`} type="email" className="field py-1 text-sm" placeholder="Email, to copy them" value={email} onChange={(e) => setEmail(e.target.value)} onBlur={() => email.trim() !== s.email && updateStaff(s.id, { email })} />
    </li>
  );
}

/** Where guests fill in the form. Answers land on the Follow-ups tab with their follow-ups already made. */
function FormLink() {
  const [copied, setCopied] = useState(false);
  const [url, setUrl] = useState('/next-steps');
  useEffect(() => setUrl(`${window.location.origin}/next-steps`), []);
  return (
    <Panel title="The My Next Steps form">
      <div className="space-y-2 p-4 text-sm">
        <p className="text-ink-soft">Guests fill this in after the Experience, with no sign-in. Each answer shows up here straight away, with its follow-ups made. It only offers churches that are not Closed.</p>
        <div className="flex gap-2">
          <input aria-label="Form link" readOnly className="field flex-1" value={url} onFocus={(e) => e.target.select()} />
          <button className="btn-ghost" onClick={async () => { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>{copied ? 'Copied' : 'Copy'}</button>
          <a className="btn-ghost" href="/next-steps" target="_blank" rel="noreferrer">Open</a>
        </div>
        <p className="text-xs text-ink-soft">Test answers make real follow-ups. Use your own email, then close them.</p>
      </div>
    </Panel>
  );
}

export function Settings() {
  const { nextSteps, staff, profile, updateNextStep, addStaff, rerouteFollowUps } = useLive();
  const [name, setName] = useState('');
  const [team, setTeam] = useState('Experience');
  const [confirming, setConfirming] = useState(false);
  const [result, setResult] = useState('');

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <div className="space-y-4">
        <Panel title="Who follows up">
          <p className="border-b border-line p-4 text-sm text-ink-soft">
            Each choice on the form, in priority order. A guest&rsquo;s email comes from the owner of their highest step, and copies the next person. &ldquo;Only when alone&rdquo; choices are covered by the email (prayer as a P.S.) when the guest ticked anything else.
          </p>
          <ul className="divide-y divide-line">
            {nextSteps.map((n) => <RoutingRow key={n.key} n={n} staff={staff} onChange={(patch) => updateNextStep(n.key, patch)} />)}
          </ul>
          {profile?.isAdmin && (
            <div className="border-t border-line p-4">
              <h3 className="text-sm font-bold">Apply these rules to follow-ups nobody has started</h3>
              <p className="mt-1 text-xs text-ink-soft">Remakes the follow-ups of every guest whose follow-ups are all still To do, with no reminder and nothing logged with them since they answered. It shows in History as one change you can put back.</p>
              {confirming ? (
                <div className="mt-2 flex gap-2">
                  <button className="btn-primary" onClick={async () => {
                    setConfirming(false);
                    const r = await rerouteFollowUps();
                    if (r) setResult(`Done: ${r.guests} guests, ${r.removed} follow-ups replaced by ${r.made}.`);
                  }}>Yes, apply them</button>
                  <button className="btn-ghost" onClick={() => setConfirming(false)}>Cancel</button>
                </div>
              ) : (
                <button className="btn-ghost mt-2" onClick={() => { setResult(''); setConfirming(true); }}>Apply the rules again</button>
              )}
              {result && <p className="mt-2 text-sm font-semibold text-good">{result}</p>}
            </div>
          )}
        </Panel>
        <Panel title="How each route works">
          <dl className="space-y-2 p-4 text-sm">
            {ROUTES.map((r) => <div key={r}><dt className="font-semibold">{r === 'None' ? 'No follow-up' : r}</dt><dd className="text-ink-soft">{ROUTE_HELP[r]}</dd></div>)}
          </dl>
        </Panel>
      </div>
      <div className="space-y-4">
        <FormLink />
        <Panel title="What the emails say">
          <div className="space-y-4 p-4">{FIELDS.map((f) => <SettingField key={f.key} f={f} />)}</div>
        </Panel>
        <Panel title="Staff emails">
          <p className="px-4 pt-3 text-xs text-ink-soft">Used to copy someone on a guest&rsquo;s email.</p>
          <ul className="divide-y divide-line">{staff.map((s) => <StaffEmail key={s.id} s={s} />)}</ul>
        </Panel>
        <Panel title="Add a staff member">
          <form className="space-y-3 p-4" onSubmit={async (e) => { e.preventDefault(); if (await addStaff(name, team)) setName(''); }}>
            <p className="text-sm text-ink-soft">So a follow-up can be given to them by name. This does not give them a sign-in.</p>
            <div><label htmlFor="st-name" className="label">Full name</label><input id="st-name" className="field" value={name} onChange={(e) => setName(e.target.value)} /></div>
            <div>
              <label htmlFor="st-team" className="label">Team</label>
              <select id="st-team" className="field" value={team} onChange={(e) => setTeam(e.target.value)}>
                {['FAM', 'Family Care', 'Experience', 'Development', 'Leadership', 'Admin'].map((t) => <option key={t}>{t}</option>)}
              </select>
            </div>
            <button type="submit" className="btn-ghost w-full" disabled={!name.trim()}>Add</button>
          </form>
        </Panel>
      </div>
    </div>
  );
}

function RoutingRow({ n, staff, onChange }: { n: NextStep; staff: Staff[]; onChange: (patch: Partial<Pick<NextStep, 'action' | 'route' | 'ownerId' | 'fallbackOwnerId' | 'active'>>) => void }) {
  const [action, setAction] = useState(n.action);
  return (
    <li className={`grid gap-3 p-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] ${n.active ? '' : 'opacity-60'}`}>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2"><Badge tone={trackTone(n.track)}>{n.track}</Badge>{n.onlyAlone && <Badge>Only when alone</Badge>}{!n.active && <Badge>Switched off</Badge>}</div>
        <p className="mt-1 text-sm">&ldquo;{n.label}&rdquo;</p>
        <label className="mt-2 flex items-center gap-2 text-xs text-ink-soft">
          <input type="checkbox" checked={n.active} onChange={(e) => onChange({ active: e.target.checked })} />
          Make follow-ups for this choice
        </label>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className="col-span-2">
          <label htmlFor={`rt-a-${n.key}`} className="label">What to do</label>
          <input id={`rt-a-${n.key}`} className="field" value={action} onChange={(e) => setAction(e.target.value)} onBlur={() => action !== n.action && onChange({ action })} />
        </div>
        <div>
          <label htmlFor={`rt-r-${n.key}`} className="label">Goes to</label>
          <select id={`rt-r-${n.key}`} className="field" value={n.route} onChange={(e) => onChange({ route: e.target.value as Route })}>
            {ROUTES.map((r) => <option key={r} value={r}>{r === 'None' ? 'No follow-up' : r}</option>)}
          </select>
        </div>
        {n.route === 'Church coach' ? (
          <div>
            <label htmlFor={`rt-f-${n.key}`} className="label">No FAM or no church</label>
            <select id={`rt-f-${n.key}`} className="field" value={n.fallbackOwnerId ?? ''} onChange={(e) => onChange({ fallbackOwnerId: e.target.value || null })}>
              <option value="">FAM queue</option>
              {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
        ) : (
          <div>
            <label htmlFor={`rt-o-${n.key}`} className="label">Named owner</label>
            <select id={`rt-o-${n.key}`} className="field" value={n.ownerId ?? ''} disabled={n.route !== 'Named owner'} onChange={(e) => onChange({ ownerId: e.target.value || null })}>
              <option value="">Nobody yet</option>
              {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
        )}
      </div>
    </li>
  );
}
