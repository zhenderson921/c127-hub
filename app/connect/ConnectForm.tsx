'use client';

import { useEffect, useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase';
import { ChurchPicker, NO_CHURCH, NOT_LISTED, Question, type Church } from '../next-steps/NextStepsForm';

// The choices exactly as c127.org/connect words them.
export const FAMILY_KINDS = [
  'Foster Family',
  'Relative/Kinship caregiver',
  'Adoptive Family',
  'Biological Family (Reunified)',
  'Non-Relative Caregiver',
  'Former-Foster Family',
  'Other (Explain in comments)',
];

export const SUPPORT = [
  'Connecting with other foster/kinship and adoptive families (playdates/ tea time/ dad’s group)',
  'Emotional strengthening and prayer, especially during difficult times',
  'Help better navigate and troubleshoot when I feel I need to advocate for my child',
  'Trainings for hours or to better parent children from hard places',
  'An engineered care community of volunteers that can wrap around to support my family (meals/ babysitting/ prayer/ community)',
  'Occasional backup caregivers or respite',
  'Counseling - marriage or parent/coaching support',
  'Connect to a place to swap clothes or learn about donated stuff or furniture',
];

const EMPTY = {
  first_name: '', last_name: '', email: '', phone: '',
  spouse_first_name: '', spouse_last_name: '', spouse_email: '', spouse_phone: '',
  street: '', unit: '', city: '', state: 'FL', zip: '', birthdate: '',
  children_count: '', children_text: '', heard_from: '', profession: '', spouse_profession: '',
  began: '', placements: '', favorite_meal: '', prayer: '', other: '', website: '',
};

function Checks({ options, value, onChange }: { options: string[]; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="mt-2 space-y-1">
      {options.map((o) => (
        <label key={o} className={`flex cursor-pointer items-start gap-3 rounded-md border px-3 py-2.5 text-sm ${value.includes(o) ? 'border-brand bg-brand-light' : 'border-line bg-white'}`}>
          <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[#00A499]" checked={value.includes(o)} onChange={() => onChange(value.includes(o) ? value.filter((x) => x !== o) : [...value, o])} />
          <span>{o}</span>
        </label>
      ))}
    </div>
  );
}

export function ConnectForm() {
  const [churches, setChurches] = useState<Church[]>([]);
  const [loadError, setLoadError] = useState(false);
  const [f, setF] = useState(EMPTY);
  const [kinds, setKinds] = useState<string[]>([]);
  const [support, setSupport] = useState<string[]>([]);
  const [church, setChurch] = useState('');
  const [churchTyped, setChurchTyped] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const sb = supabaseBrowser();
    if (!sb) { setLoadError(true); return; }
    sb.rpc('family_connect_form').then(({ data, error: err }) => {
      if (err || !data) { setLoadError(true); return; }
      setChurches(data.churches ?? []);
    });
  }, []);

  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const text = (k: keyof typeof EMPTY, label: string, opts: { required?: boolean; hint?: string; type?: string; auto?: string; area?: boolean } = {}) => (
    <Question label={label} required={opts.required} hint={opts.hint} htmlFor={`fc-${k}`}>
      {opts.area ? (
        <textarea id={`fc-${k}`} rows={3} className="field" value={f[k]} onChange={set(k)} />
      ) : (
        <input id={`fc-${k}`} type={opts.type ?? 'text'} autoComplete={opts.auto} className="field" value={f[k]} onChange={set(k)} />
      )}
    </Question>
  );

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    const missing = [
      !f.first_name.trim() && 'your first name',
      !f.last_name.trim() && 'your last name',
      !f.email.trim() && 'your email',
      !f.phone.trim() && 'your phone',
      (!f.street.trim() || !f.city.trim() || !f.state.trim() || !f.zip.trim()) && 'your address',
      !f.birthdate && 'your birthdate',
      !kinds.length && 'how you classify your family',
      !f.children_count.trim() && 'the number of children at home',
      !f.children_text.trim() && 'your children’s names and ages',
      !f.heard_from.trim() && 'how you heard about C127',
      !support.length && 'the kinds of support that would help',
      !f.profession.trim() && 'your profession and company',
      !f.began.trim() && 'when you began fostering or adopted',
    ].filter(Boolean);
    if (missing.length) { setError(`Please add ${missing.join(', ')}.`); return; }
    const sb = supabaseBrowser();
    if (!sb) return;
    setBusy(true);
    const { error: err } = await sb.rpc('submit_family_connect', {
      a: {
        ...f,
        family_kinds: kinds,
        support,
        church_id: church && church !== NOT_LISTED && church !== NO_CHURCH ? church : '',
        church_text: church === NOT_LISTED ? churchTyped : '',
      },
    });
    setBusy(false);
    if (err) {
      setError(err.message && !/function|permission|schema/i.test(err.message) ? err.message : 'Something went wrong sending the form. Please try again in a moment.');
      return;
    }
    setDone(true);
    window.scrollTo({ top: 0 });
  }

  return (
    <div className="min-h-screen bg-paper">
      <header className="bg-[#262626]">
        <div className="mx-auto flex max-w-2xl items-center px-4 py-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/c127-logo-white.png" alt="Commission 127" className="h-9 w-auto" />
        </div>
      </header>
      <main className="mx-auto max-w-2xl px-4 py-8">
        <h1 className="font-display text-4xl tracking-wide text-ink">Get Connected</h1>
        {done ? (
          <div className="mt-6 rounded-lg border border-line bg-white p-6">
            <p className="text-lg font-semibold">Thank you, {f.first_name.trim()}.</p>
            <p className="mt-2 text-ink-soft">We are so glad you reached out. Someone from our Family Care team will be in touch soon.</p>
          </div>
        ) : (
          <form onSubmit={submit} noValidate className="mt-4 space-y-7">
            <p className="text-ink-soft">We would love to connect with you! We are inspired by all of our foster, kinship, biological and adoptive families and would like to hear how best to connect with you.</p>
            <p className="text-ink-soft">One way you can indicate on the form below is interest in having a Care Community, a group of 6 to 10 individuals who walk alongside a family for a year. They provide tangible support through bringing a weekly meal, transporting children to appointments, mentoring children, offering monthly babysitting and various other ways.</p>
            {loadError && <p className="rounded-md border border-warn bg-warn-light/60 px-3 py-2 text-sm">The form could not load. Please check your connection and refresh the page.</p>}

            <div className="grid gap-4 sm:grid-cols-2">
              {text('first_name', 'First name', { required: true, auto: 'given-name' })}
              {text('last_name', 'Last name', { required: true, auto: 'family-name' })}
              {text('email', 'Email', { required: true, type: 'email', auto: 'email' })}
              {text('phone', 'Phone', { required: true, type: 'tel', auto: 'tel' })}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {text('spouse_first_name', 'Spouse’s first name (if applicable)')}
              {text('spouse_last_name', 'Spouse’s last name')}
              {text('spouse_email', 'Spouse’s email (if applicable)', { type: 'email' })}
              {text('spouse_phone', 'Spouse’s phone (if applicable)', { type: 'tel' })}
            </div>
            <fieldset className="space-y-3">
              <legend className="text-[15px] font-semibold leading-snug">Address<span className="text-brand-dark" aria-hidden> *</span></legend>
              {text('street', 'Address line 1', { auto: 'address-line1' })}
              {text('unit', 'Address line 2', { auto: 'address-line2' })}
              <div className="grid gap-4 sm:grid-cols-3">
                {text('city', 'City', { auto: 'address-level2' })}
                {text('state', 'State', { auto: 'address-level1' })}
                {text('zip', 'ZIP code', { auto: 'postal-code' })}
              </div>
            </fieldset>
            {text('birthdate', 'Your birthdate', { required: true, type: 'date', hint: 'We promise no embarrassing songs!' })}
            <fieldset>
              <legend className="text-[15px] font-semibold leading-snug">How would you classify your family?<span className="text-brand-dark" aria-hidden> *</span></legend>
              <Checks options={FAMILY_KINDS} value={kinds} onChange={setKinds} />
            </fieldset>
            <Question label="Church you attend (if applicable)" htmlFor="ns-church">
              <ChurchPicker churches={churches} value={church} onChange={setChurch} typed={churchTyped} onTyped={setChurchTyped} />
            </Question>
            {text('children_count', 'Total number of children at home', { required: true, hint: 'Indicate bio, foster or adoptive.' })}
            {text('children_text', 'List children’s first name(s), age, gender and relationship (foster/adopt/bio/kin)', { required: true, area: true })}
            {text('heard_from', 'How did you hear about C127?', { required: true, hint: 'List a specific person’s name if applicable.' })}
            <fieldset>
              <legend className="text-[15px] font-semibold leading-snug">What types of support would be helpful for your family?<span className="text-brand-dark" aria-hidden> *</span></legend>
              <Checks options={SUPPORT} value={support} onChange={setSupport} />
            </fieldset>
            <div className="grid gap-4 sm:grid-cols-2">
              {text('profession', 'Your profession and company', { required: true })}
              {text('spouse_profession', 'Your spouse’s profession and company')}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {text('began', 'Month/year you began fostering or adopted', { required: true })}
              {text('placements', 'How many placements have you had in your home (if applicable)?')}
            </div>
            {text('favorite_meal', 'What is your go-to favorite family meal?')}
            {text('prayer', 'How can we specifically be praying for you?', { area: true })}
            {text('other', 'What else would be helpful for us to know about your family or situation?', { area: true })}
            {/* Hidden from people; bots fill it in. */}
            <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
              <label>Website<input tabIndex={-1} autoComplete="off" value={f.website} onChange={set('website')} /></label>
            </div>
            {error && <p role="alert" className="rounded-md border border-warn bg-warn-light/60 px-3 py-2 text-sm">{error}</p>}
            <button type="submit" className="btn-primary w-full py-3 text-base" disabled={busy || loadError}>{busy ? 'Sending…' : 'Submit'}</button>
          </form>
        )}
      </main>
    </div>
  );
}
