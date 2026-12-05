'use client';

import { useEffect, useMemo, useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase';

type Step = { key: string; label: string };
export type Church = { id: string; name: string; campus: string | null; town: string | null };

const DESCRIBES = [
  'Current FAM Volunteer with my church/Advocate',
  'Child Welfare Professional',
  'Not yet involved with Commission 127',
  'Financial donor of Commission 127',
  'Foster/Adoptive/Kinship family',
  'Other',
];

/** Take someone to the first thing they missed, so they are not left hunting up a long form on a phone. */
export function goTo(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) el.focus({ preventScroll: true });
}
/** What every choice row on the public forms looks like: a whole card to tap. */
export const choiceRow = (on: boolean) => `flex min-h-[3rem] cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-2.5 text-[15px] leading-snug active:scale-[0.99] sm:rounded-md sm:text-sm ${on ? 'border-brand bg-brand-light' : 'border-line bg-white'}`;

export const NOT_LISTED = 'not-listed';
export const NO_CHURCH = 'none';

function churchLabel(c: Church) {
  const where = c.campus || c.town;
  return where ? `${c.name} (${where})` : c.name;
}

export function Question({ label, required, hint, children, htmlFor }: { label: string; required?: boolean; hint?: string; children: React.ReactNode; htmlFor?: string }) {
  const Tag = htmlFor ? 'label' : 'div';
  return (
    <div>
      <Tag {...(htmlFor ? { htmlFor } : {})} className="block text-[15px] font-semibold leading-snug text-ink">
        {label}{required && <span className="text-brand-dark" aria-hidden> *</span>}
      </Tag>
      {hint && <p className="mt-0.5 text-sm text-ink-soft">{hint}</p>}
      <div className="mt-2">{children}</div>
    </div>
  );
}

export function ChurchPicker({ churches, value, onChange, typed, onTyped }: { churches: Church[]; value: string; onChange: (v: string) => void; typed: string; onTyped: (v: string) => void }) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const picked = churches.find((c) => c.id === value);
  const matches = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    return churches.filter((c) => words.every((w) => churchLabel(c).toLowerCase().includes(w))).slice(0, 8);
  }, [q, churches]);

  if (picked || value === NO_CHURCH) {
    return (
      <div className="flex min-h-[3rem] items-center justify-between gap-3 rounded-xl border border-brand bg-brand-light px-3.5 py-2 text-[15px] sm:rounded-md sm:text-sm">
        <span className="font-semibold">{picked ? churchLabel(picked) : 'I don’t attend a church right now'}</span>
        <button type="button" className="shrink-0 py-1.5 text-sm font-semibold text-brand-dark underline" onClick={() => { onChange(''); setQ(''); }}>Change</button>
      </div>
    );
  }
  if (value === NOT_LISTED) {
    return (
      <div className="space-y-2">
        <input id="ns-church" className="field" placeholder="Church name and city" value={typed} onChange={(e) => onTyped(e.target.value)} autoComplete="off" />
        <button type="button" className="text-sm font-semibold text-brand-dark underline" onClick={() => onChange('')}>Search the list again</button>
      </div>
    );
  }
  return (
    <div className="relative">
      <input
        id="ns-church"
        className="field scroll-mt-4"
        autoCorrect="off"
        enterKeyHint="search"
        placeholder="Start typing your church’s name"
        value={q}
        autoComplete="off"
        role="combobox"
        aria-expanded={open && q.length > 0}
        aria-controls="ns-church-list"
        // On a phone the keyboard covers half the screen, so bring the box to the top where the matches can be seen.
        onFocus={(e) => { setOpen(true); if (window.matchMedia('(max-width: 640px)').matches) e.currentTarget.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}
        onChange={(e) => { setQ(e.target.value); setOpen(true); }}
      />
      {open && q.trim() && (
        <ul id="ns-church-list" role="listbox" className="absolute left-0 right-0 z-20 mt-1 max-h-72 overflow-y-auto rounded-md border border-line bg-white py-1 shadow-lg">
          {matches.map((c) => (
            <li key={c.id}>
              <button type="button" role="option" aria-selected={false} className="block w-full px-3 py-3 text-left text-[15px] hover:bg-brand-light active:bg-brand-light sm:py-2 sm:text-sm" onClick={() => { onChange(c.id); setOpen(false); }}>{churchLabel(c)}</button>
            </li>
          ))}
          <li className="border-t border-line">
            <button type="button" className="block w-full px-3 py-3 text-left text-[15px] font-semibold text-brand-dark hover:bg-brand-light sm:py-2 sm:text-sm" onClick={() => { onTyped(q.trim()); onChange(NOT_LISTED); setOpen(false); }}>My church isn&rsquo;t listed</button>
          </li>
        </ul>
      )}
      <button type="button" className="mt-1 py-2 text-sm text-ink-soft underline" onClick={() => onChange(NO_CHURCH)}>I don&rsquo;t attend a church right now</button>
    </div>
  );
}

export function NextStepsForm() {
  const [steps, setSteps] = useState<Step[]>([]);
  const [churches, setChurches] = useState<Church[]>([]);
  const [loadError, setLoadError] = useState(false);
  const [f, setF] = useState({
    email: '', wall_words: '', feeling: '', heard_from: '', first_name: '', last_name: '', phone: '', social: '', comments: '', other: '', website: '',
  });
  const [picked, setPicked] = useState<string[]>([]);
  const [describes, setDescribes] = useState<string[]>([]);
  const [likely, setLikely] = useState('');
  const [church, setChurch] = useState('');
  const [churchTyped, setChurchTyped] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const sb = supabaseBrowser();
    if (!sb) { setLoadError(true); return; }
    sb.rpc('next_steps_form').then(({ data, error: err }) => {
      if (err || !data) { setLoadError(true); return; }
      setSteps(data.steps ?? []);
      setChurches(data.churches ?? []);
    });
  }, []);

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const toggle = (list: string[], setList: (v: string[]) => void, v: string) => setList(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    const missing = ([
      [!f.email.trim(), 'your email', 'ns-email'],
      [!f.wall_words.trim(), 'the words you wrote on the wall', 'ns-wall'],
      [!f.feeling.trim(), 'how you are feeling', 'ns-feel'],
      [!picked.length, 'a next step', 'ns-steps'],
      [!f.first_name.trim(), 'your first name', 'ns-first'],
      [!f.last_name.trim(), 'your last name', 'ns-last'],
      [!f.phone.trim(), 'your phone number', 'ns-phone'],
      [!describes.length, 'what describes you', 'ns-describes'],
      [!likely, 'how likely you are to share', 'ns-likely'],
    ] as [boolean, string, string][]).filter(([is]) => is);
    if (missing.length) {
      setError(`Please add ${missing.map(([, what]) => what).join(', ')}.`);
      goTo(missing[0][2]);
      return;
    }
    const sb = supabaseBrowser();
    if (!sb) return;
    setBusy(true);
    const { error: err } = await sb.rpc('submit_next_steps', {
      a: {
        ...f,
        next_steps: picked,
        describes: describes.map((d) => (d === 'Other' && f.other.trim() ? `Other: ${f.other.trim()}` : d)),
        likely_to_invite: likely,
        church_id: church && church !== NOT_LISTED && church !== NO_CHURCH ? church : '',
        church_text: church === NOT_LISTED ? churchTyped : '',
      },
    });
    setBusy(false);
    if (err) {
      setError(err.message && !/function|permission|schema/i.test(err.message) ? err.message : 'Something went wrong saving your answers. Please try again in a moment.');
      return;
    }
    setDone(true);
    window.scrollTo({ top: 0 });
  }

  return (
    <div className="phone-ui min-h-screen bg-paper">
      <header className="pt-safe bg-[#262626]">
        <div className="mx-auto flex max-w-2xl items-center px-4 py-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/c127-logo-white.png" alt="Commission 127" className="h-9 w-auto" />
        </div>
      </header>
      <main className="mx-auto max-w-2xl px-4 pb-[max(2rem,env(safe-area-inset-bottom))] pt-6 sm:py-8">
        <h1 className="font-display text-4xl tracking-wide text-ink">My Next Steps</h1>
        {done ? (
          <div className="mt-6 rounded-lg border border-line bg-white p-6">
            <p className="text-lg font-semibold">Thank you, {f.first_name.trim()}.</p>
            <p className="mt-2 text-ink-soft">We are grateful you walked through the Experience today. Someone from our team will be in touch soon about the next steps you picked.</p>
          </div>
        ) : (
          <form onSubmit={submit} noValidate className="mt-4 space-y-7">
            <p className="text-ink-soft">We are so honored that you took time today to walk through the Experience and learn more about the often invisible crisis right here in our backyard and how YOU can be part of the change. Please answer the following questions.</p>
            {loadError && <p className="rounded-md border border-warn bg-warn-light/60 px-3 py-2 text-sm">The form could not load. Please check your connection and refresh the page.</p>}

            <Question label="Your email" required htmlFor="ns-email">
              <input id="ns-email" type="email" autoComplete="email" inputMode="email" autoCapitalize="none" autoCorrect="off" enterKeyHint="next" className="field" value={f.email} onChange={set('email')} />
            </Question>
            <Question label="What word(s) did you write down on the wall towards the end of the Experience?" required htmlFor="ns-wall">
              <input id="ns-wall" className="field" value={f.wall_words} onChange={set('wall_words')} />
            </Question>
            <Question label="After the video message at the very end, what words come to mind now or how are you feeling?" required htmlFor="ns-feel">
              <textarea id="ns-feel" rows={3} className="field" value={f.feeling} onChange={set('feeling')} />
            </Question>
            <fieldset id="ns-steps" className="scroll-mt-4">
              <legend className="text-[15px] font-semibold leading-snug">You heard that you have a part to play in all of this: while not all are called to foster, we are all called to care. What next steps might you be willing to take or be interested in pursuing further?<span className="text-brand-dark" aria-hidden> *</span></legend>
              <p className="mt-0.5 text-sm text-ink-soft">Select any and all.</p>
              <div className="mt-2 space-y-1.5">
                {steps.map((s) => (
                  <label key={s.key} className={choiceRow(picked.includes(s.key))}>
                    <input type="checkbox" className="h-5 w-5 shrink-0 accent-[#00A499]" checked={picked.includes(s.key)} onChange={() => toggle(picked, setPicked, s.key)} />
                    <span>{s.label}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <Question label="How did you hear about the Experience, and if you came with others today, who did you come with?" htmlFor="ns-heard">
              <textarea id="ns-heard" rows={2} className="field" value={f.heard_from} onChange={set('heard_from')} />
            </Question>
            <div className="grid gap-4 sm:grid-cols-2">
              <Question label="First name" required htmlFor="ns-first"><input id="ns-first" autoComplete="given-name" autoCapitalize="words" enterKeyHint="next" className="field" value={f.first_name} onChange={set('first_name')} /></Question>
              <Question label="Last name" required htmlFor="ns-last"><input id="ns-last" autoComplete="family-name" autoCapitalize="words" enterKeyHint="next" className="field" value={f.last_name} onChange={set('last_name')} /></Question>
            </div>
            <Question label="Phone number" required htmlFor="ns-phone">
              <input id="ns-phone" type="tel" autoComplete="tel" inputMode="tel" className="field" value={f.phone} onChange={set('phone')} />
            </Question>
            <Question label="Your home church" htmlFor="ns-church">
              <ChurchPicker churches={churches} value={church} onChange={setChurch} typed={churchTyped} onTyped={setChurchTyped} />
            </Question>
            <fieldset id="ns-describes" className="scroll-mt-4">
              <legend className="text-[15px] font-semibold leading-snug">Which of the following describes you?<span className="text-brand-dark" aria-hidden> *</span></legend>
              <p className="mt-0.5 text-sm text-ink-soft">Select as many as apply.</p>
              <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
                {DESCRIBES.map((d) => (
                  <label key={d} className={choiceRow(describes.includes(d))}>
                    <input type="checkbox" className="h-5 w-5 shrink-0 accent-[#00A499]" checked={describes.includes(d)} onChange={() => toggle(describes, setDescribes, d)} />
                    <span>{d}</span>
                  </label>
                ))}
              </div>
              {describes.includes('Other') && <input aria-label="Other: tell us more" placeholder="Tell us more" className="field mt-2" value={f.other} onChange={set('other')} />}
            </fieldset>
            <Question label="Your LinkedIn, Facebook or Instagram handle" htmlFor="ns-social">
              <input id="ns-social" autoCapitalize="none" autoCorrect="off" className="field" value={f.social} onChange={set('social')} />
            </Question>
            <fieldset id="ns-likely" className="scroll-mt-4">
              <legend className="text-[15px] font-semibold leading-snug">How likely are you to invite or share with others to experience the Vulnerable Child Experience?<span className="text-brand-dark" aria-hidden> *</span></legend>
              <div className="mt-2 grid grid-cols-5 gap-1.5">
                {['1', '2', '3', '4', '5'].map((n) => (
                  <label key={n} className={`flex h-12 cursor-pointer flex-col items-center justify-center rounded-xl border text-base font-semibold active:scale-[0.97] sm:rounded-md ${likely === n ? 'border-brand bg-brand text-white' : 'border-line bg-white'}`}>
                    <input type="radio" name="ns-likely" className="sr-only" checked={likely === n} onChange={() => setLikely(n)} />
                    {n}
                  </label>
                ))}
              </div>
              <div className="mt-1 flex justify-between text-xs text-ink-soft"><span>Very unlikely</span><span>Definitely will</span></div>
            </fieldset>
            <Question label="Anything else you’d like to share with us? Any questions you still have or would like to chat about?" htmlFor="ns-comments">
              <textarea id="ns-comments" rows={3} className="field" value={f.comments} onChange={set('comments')} />
            </Question>
            {/* Hidden from people; bots fill it in. */}
            <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
              <label>Website<input tabIndex={-1} autoComplete="off" value={f.website} onChange={set('website')} /></label>
            </div>
            {error && <p role="alert" className="rounded-md border border-warn bg-warn-light/60 px-3 py-2 text-sm">{error}</p>}
            <button type="submit" className="btn-primary h-14 w-full rounded-xl text-base sm:h-auto sm:rounded-md sm:py-3" disabled={busy || loadError}>{busy ? 'Sending…' : 'Submit'}</button>
          </form>
        )}
      </main>
    </div>
  );
}
