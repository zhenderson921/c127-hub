'use client';

import { useMemo, useState } from 'react';
import { Badge, Panel } from '@/components/ui';
import { buildEmail, emailSettings, toHtml } from '@/lib/live/followup';
import { useLive } from '@/lib/live/store';
import { trackTone } from './GuestDetail';

const SITUATIONS = [
  { key: 'fam-link', label: 'Church has a FAM and a MyFAM link' },
  { key: 'fam', label: 'Church has a FAM, no MyFAM link saved' },
  { key: 'no-fam', label: 'Church has no FAM' },
  { key: 'none', label: 'No church given' },
] as const;

const DESCRIBES = ['Foster/Adoptive/Kinship family', 'Child Welfare Professional'];

const EXAMPLES: { label: string; steps: string[] }[] = [
  { label: 'Foster, serve and pray', steps: ['foster', 'meal', 'pray'] },
  { label: 'Start a FAM and foster', steps: ['start_fam', 'foster'] },
  { label: 'Serve and give', steps: ['meal', 'give'] },
  { label: 'Give only', steps: ['give'] },
  { label: 'Pray only', steps: ['pray'] },
  { label: 'Not sure', steps: ['not_sure'] },
  { label: 'Foster family', steps: ['already_family'] },
  { label: 'Child welfare career', steps: ['already_career'] },
  { label: 'Not the right season', steps: ['not_now'] },
];

/** Every email the hub can write, built from any mix of choices, to read before anything is sent. */
export function EmailPreview() {
  const { nextSteps, settings, staff } = useLive();
  const [steps, setSteps] = useState<string[]>(['foster', 'meal', 'pray']);
  const [situation, setSituation] = useState<(typeof SITUATIONS)[number]['key']>('fam-link');
  const [describes, setDescribes] = useState<string[]>([]);
  const [catchUp, setCatchUp] = useState(false);

  const owners = useMemo(() => {
    const byKey = new Map(nextSteps.map((n) => [n.key, n]));
    const name = (id: string | null | undefined) => staff.find((s) => s.id === id)?.name;
    const who = (n: string | undefined) => (n ? { first: n.split(' ')[0], full: n } : undefined);
    const coach = { first: 'Your church’s FAM coach', full: 'Your church’s FAM coach' };
    const serveOwner = situation.startsWith('fam') ? coach : who(name(byKey.get('meal')?.fallbackOwnerId));
    return {
      foster: who(name(byKey.get('foster')?.ownerId)),
      lead: situation.startsWith('fam') ? coach : who(name(byKey.get('start_fam')?.fallbackOwnerId)),
      serve: serveOwner,
      talk: who(name(byKey.get('not_sure')?.ownerId)),
      give: who(name(byKey.get('give')?.ownerId)),
    };
  }, [nextSteps, staff, situation]);

  const email = useMemo(() => {
    const order = ['foster', 'lead', 'serve', 'talk', 'give'] as const;
    const parts = { foster: steps.includes('foster'), lead: steps.includes('start_fam'), serve: steps.includes('meal') || steps.includes('connect_weekly'), talk: steps.includes('not_sure'), give: steps.includes('give') };
    const firstPart = order.find((p) => parts[p] && (p !== 'give' || order.filter((q) => parts[q]).length === 1));
    const sender = firstPart ? owners[firstPart] : owners.foster;
    return buildEmail({
      first: 'Jordan',
      steps,
      describes,
      church: situation === 'none' ? null : { name: 'Sample Church', hasFam: situation.startsWith('fam'), myfamUrl: situation === 'fam-link' ? 'https://myf.am/example' : '' },
      churchTyped: '',
      catchUp,
      sender: sender ?? null,
      owners: Object.fromEntries(Object.entries(owners).filter(([, v]) => v)),
      settings: emailSettings(settings),
    });
  }, [steps, describes, situation, catchUp, owners, settings]);

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
      <Panel title="Pick what a guest ticked">
        <div className="space-y-4 p-4 text-sm">
          <div>
            <div className="label">Examples</div>
            <div className="flex flex-wrap gap-1.5">
              {EXAMPLES.map((e) => <button key={e.label} className="rounded-full border border-line px-2.5 py-1 text-xs font-semibold hover:border-brand" onClick={() => setSteps(e.steps)}>{e.label}</button>)}
            </div>
          </div>
          <fieldset>
            <legend className="label">Next steps</legend>
            <div className="space-y-1.5">
              {nextSteps.map((n) => (
                <label key={n.key} className="flex items-start gap-2">
                  <input type="checkbox" className="mt-1" checked={steps.includes(n.key)} onChange={(e) => setSteps(e.target.checked ? [...steps, n.key] : steps.filter((k) => k !== n.key))} />
                  <span><Badge tone={trackTone(n.track)}>{n.track}</Badge> <span className="text-ink-soft">{n.label}</span></span>
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="label">Their church</legend>
            {SITUATIONS.map((s) => (
              <label key={s.key} className="flex items-center gap-2"><input type="radio" name="ep-church" checked={situation === s.key} onChange={() => setSituation(s.key)} />{s.label}</label>
            ))}
          </fieldset>
          <fieldset>
            <legend className="label">Describes themselves as</legend>
            {DESCRIBES.map((d) => (
              <label key={d} className="flex items-center gap-2"><input type="checkbox" checked={describes.includes(d)} onChange={(e) => setDescribes(e.target.checked ? [...describes, d] : describes.filter((x) => x !== d))} />{d}</label>
            ))}
          </fieldset>
          <label className="flex items-center gap-2"><input type="checkbox" checked={catchUp} onChange={(e) => setCatchUp(e.target.checked)} />An older answer (the catch-up email)</label>
        </div>
      </Panel>
      <Panel title="The email they get">
        <div className="p-4">
          {email.missing.length > 0 && <p className="mb-3 rounded-md border border-warn bg-warn-light/60 px-3 py-2 text-xs">Not set yet, so left out: {email.missing.join(', ')}. Add on the Settings tab.</p>}
          <div className="text-sm"><span className="text-ink-soft">Subject:</span> <strong>{email.subject}</strong></div>
          <div className="mt-3 rounded-md border border-line bg-white p-4 text-sm leading-relaxed [&_a]:text-brand-dark [&_a]:underline [&_p]:mb-3" dangerouslySetInnerHTML={{ __html: toHtml(email) }} />
          <div className="mt-4 text-sm"><span className="text-ink-soft">Text message:</span> {email.text}</div>
          <p className="mt-3 text-xs text-ink-soft">Example guest and church. Real emails use the guest&rsquo;s name, their church and its MyFAM link, and the owner of each step.</p>
        </div>
      </Panel>
    </div>
  );
}
