'use client';

import { useEffect, useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase';
import { ChurchPicker, NO_CHURCH, NOT_LISTED, Question, choiceRow, goTo, type Church } from '../next-steps/NextStepsForm';

// The questions and choices as C127's HubSpot family form words them (Betsey, 2026-12-03).

export const ROLES = ['Foster Mom', 'Foster Dad', 'Adoptive Mom', 'Adoptive Dad', 'Kinship Mom', 'Kinship Dad', 'Non-Relative Mom', 'Non-Relative Dad'];

export const FAMILY_KINDS = ['Foster Family', 'Adoptive Family', 'Kinship/Relative Caregiver', 'Non-Relative Caregiver'];

export const SUPPORT = [
  'Connection / Community',
  'Resources',
  'Special Events/ Retreats',
  'A Care Community of volunteers that wrap around to support my family (meals/ babysitting/ prayer/ community)',
  'Trainings/Support groups',
];

/** Asked once for each person at home, after the family picks how many there are. */
export const PERSON_QUESTIONS: { key: string; label: string; type?: 'text' | 'year' | 'select'; options?: string[] }[] = [
  { key: 'name', label: 'Name' },
  { key: 'birth_year', label: 'Year of Birth', type: 'year' },
  { key: 'gender', label: 'Gender', type: 'select', options: ['Female', 'Male'] },
  { key: 'relationship', label: 'Relationship to your Family', type: 'select', options: ['Bio', 'Foster', 'Adoptive', 'Kinship', 'Guardian'] },
];

const MAX_PEOPLE = 10;

const EMPTY = {
  first_name: '', last_name: '', role: '', email: '', phone: '',
  spouse_first_name: '', spouse_last_name: '', spouse_email: '', spouse_phone: '',
  street: '', unit: '', city: '', county: '', state: 'FL', zip: '', birthdate: '',
  began: '', placements: '', people_count: '', heard_from: '', profession: '', spouse_profession: '',
  favorite_meal: '', prayer: '', other: '', website: '',
};

function Checks({ options, value, onChange }: { options: string[]; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="mt-2 space-y-1.5">
      {options.map((o) => (
        <label key={o} className={choiceRow(value.includes(o))}>
          <input type="checkbox" className="h-5 w-5 shrink-0 accent-[#00A499]" checked={value.includes(o)} onChange={() => onChange(value.includes(o) ? value.filter((x) => x !== o) : [...value, o])} />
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
  const [people, setPeople] = useState<Record<string, string>[]>([]);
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

  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  // The right keyboard for each answer on a phone: @ for email, digits for a phone number or zip, capitals for names.
  const keys = (k: string, type?: string): React.InputHTMLAttributes<HTMLInputElement> =>
    type === 'email' ? { inputMode: 'email', autoCapitalize: 'none', autoCorrect: 'off' }
    : type === 'tel' ? { inputMode: 'tel' }
    : k === 'zip' ? { inputMode: 'numeric' }
    : k === 'placements' ? { inputMode: 'numeric' }
    : /name|city|county|street/.test(k) ? { autoCapitalize: 'words' }
    : {};
  const text = (k: keyof typeof EMPTY, label: string, opts: { required?: boolean; hint?: string; type?: string; auto?: string; area?: boolean } = {}) => (
    <Question label={label} required={opts.required} hint={opts.hint} htmlFor={`fc-${k}`}>
      {opts.area ? (
        <textarea id={`fc-${k}`} rows={3} className="field" value={f[k]} onChange={set(k)} />
      ) : (
        <input id={`fc-${k}`} type={opts.type ?? 'text'} autoComplete={opts.auto} {...keys(k, opts.type)} className="field" value={f[k]} onChange={set(k)} />
      )}
    </Question>
  );

  const count = f.people_count === '' ? 0 : Number(f.people_count);
  const setCount = (v: string) => {
    setF({ ...f, people_count: v });
    const n = v === '' ? 0 : Number(v);
    setPeople((p) => Array.from({ length: n }, (_, i) => p[i] ?? {}));
  };
  const setPerson = (i: number, k: string, v: string) => setPeople((p) => p.map((x, j) => (j === i ? { ...x, [k]: v } : x)));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    const addressGap = !f.street.trim() ? 'fc-street' : !f.city.trim() ? 'fc-city' : !f.county.trim() ? 'fc-county' : !f.state.trim() ? 'fc-state' : !f.zip.trim() ? 'fc-zip' : '';
    const missing = ([
      [!f.first_name.trim(), 'your first name', 'fc-first_name'],
      [!f.last_name.trim(), 'your last name', 'fc-last_name'],
      [!f.role, 'your role', 'fc-role'],
      [!f.email.trim(), 'your email', 'fc-email'],
      [!f.phone.trim(), 'your phone number', 'fc-phone'],
      [!!addressGap, 'your full address', addressGap],
      [!kinds.length, 'how you classify your family', 'fc-kinds'],
      [!f.began, 'the date you began fostering or adopted', 'fc-began'],
      [f.people_count === '', 'the total number of people at home', 'fc-people_count'],
      [!f.profession.trim(), 'your profession and company', 'fc-profession'],
    ] as [boolean, string, string][]).filter(([is]) => is);
    if (missing.length) {
      setError(`Please add ${missing.map(([, what]) => what).join(', ')}.`);
      goTo(missing[0][2]);
      return;
    }
    const sb = supabaseBrowser();
    if (!sb) return;
    setBusy(true);
    const { error: err } = await sb.rpc('submit_family_connect', {
      a: {
        ...f,
        family_kinds: kinds,
        support,
        household: people.slice(0, count),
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
    <div className="phone-ui min-h-screen bg-paper">
      <header className="pt-safe bg-[#262626]">
        <div className="mx-auto flex max-w-2xl items-center px-4 py-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/c127-logo-white.png" alt="Commission 127" className="h-9 w-auto" />
        </div>
      </header>
      <main className="mx-auto max-w-2xl px-4 pb-[max(2rem,env(safe-area-inset-bottom))] pt-6 sm:py-8">
        <h1 className="font-display text-4xl tracking-wide text-ink">Get Connected</h1>
        {done ? (
          <div className="mt-6 rounded-lg border border-line bg-white p-6">
            <p className="text-lg font-semibold">Thank you, {f.first_name.trim()}.</p>
            <p className="mt-2 text-ink-soft">We are so glad you reached out. Someone from our Family Care team will be in touch soon.</p>
          </div>
        ) : (
          <form onSubmit={submit} noValidate className="mt-4 space-y-7">
            <p className="text-ink-soft">We would love to connect with you! Commission 127 creates community by connecting foster, kinship, and adoptive families with experienced peers, supportive community care teams, local resources, and educational events focused on parenting, marriage, and spiritual encouragement.</p>
            {loadError && <p className="rounded-md border border-warn bg-warn-light/60 px-3 py-2 text-sm">The form could not load. Please check your connection and refresh the page.</p>}

            <div className="grid gap-4 sm:grid-cols-2">
              {text('first_name', 'Your First Name', { required: true, auto: 'given-name' })}
              {text('last_name', 'Your Last Name', { required: true, auto: 'family-name' })}
            </div>
            <Question label="Your Role" required htmlFor="fc-role">
              <select id="fc-role" className="field" value={f.role} onChange={set('role')}>
                <option value="">Please Select</option>
                {ROLES.map((r) => <option key={r}>{r}</option>)}
              </select>
            </Question>
            <div className="grid gap-4 sm:grid-cols-2">
              {text('email', 'Email', { required: true, type: 'email', auto: 'email' })}
              {text('phone', 'Phone Number', { required: true, type: 'tel', auto: 'tel' })}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {text('spouse_first_name', 'Spouse’s First Name (If applicable)')}
              {text('spouse_last_name', 'Spouse’s Last Name (If applicable)')}
              {text('spouse_email', 'Spouse’s Email (If applicable)', { type: 'email' })}
              {text('spouse_phone', 'Spouse’s Phone Number (If applicable)', { type: 'tel' })}
            </div>
            {text('street', 'Street Address', { required: true, auto: 'address-line1' })}
            {text('unit', 'Street Address 2', { auto: 'address-line2' })}
            <div className="grid gap-4 sm:grid-cols-2">
              {text('city', 'City', { required: true, auto: 'address-level2' })}
              {text('county', 'County', { required: true })}
              {text('state', 'State/Region', { required: true, auto: 'address-level1' })}
              {text('zip', 'Zip Code', { required: true, auto: 'postal-code' })}
            </div>
            {text('birthdate', 'Your Birthday', { type: 'date' })}
            <fieldset id="fc-kinds" className="scroll-mt-4">
              <legend className="text-[15px] font-semibold leading-snug">How would you classify your family?<span className="text-brand-dark" aria-hidden> *</span></legend>
              <p className="mt-0.5 text-sm text-ink-soft">Select all that apply</p>
              <Checks options={FAMILY_KINDS} value={kinds} onChange={setKinds} />
            </fieldset>
            <Question label="Church you attend (If applicable)" hint="Start typing and pick your church. Don’t see it? Choose “My church isn’t listed”." htmlFor="ns-church">
              <ChurchPicker churches={churches} value={church} onChange={setChurch} typed={churchTyped} onTyped={setChurchTyped} />
            </Question>
            {text('began', 'Date you began fostering or adopted', { required: true, type: 'date', hint: 'Take your best guess. If this is an upcoming placement, pick the future date.' })}
            {text('placements', 'How many placements have you had in your home (if applicable)?')}
            <Question label="Total # of people at home" required hint="Bio/Foster/Adoptive/Kinship/Guardian" htmlFor="fc-people_count">
              <select id="fc-people_count" className="field" value={f.people_count} onChange={(e) => setCount(e.target.value)}>
                <option value="">Please Select</option>
                {Array.from({ length: MAX_PEOPLE + 1 }, (_, i) => <option key={i} value={i}>{i}</option>)}
              </select>
            </Question>
            {people.length > 0 && <h2 className="text-lg font-semibold text-brand-dark">Home Members: please list everyone who resides in your home besides those listed above</h2>}
            {people.map((p, i) => (
              <fieldset key={i} className="rounded-lg border border-line bg-white p-4">
                <legend className="px-1 text-[15px] font-semibold">Person {i + 1}</legend>
                <div className="grid gap-4 sm:grid-cols-2">
                  {PERSON_QUESTIONS.map((q) => (
                    <Question key={q.key} label={q.label} htmlFor={`fc-p${i}-${q.key}`}>
                      {q.type === 'select' ? (
                        <select id={`fc-p${i}-${q.key}`} className="field" value={p[q.key] ?? ''} onChange={(e) => setPerson(i, q.key, e.target.value)}>
                          <option value="">Please Select</option>
                          {q.options?.map((o) => <option key={o}>{o}</option>)}
                        </select>
                      ) : (
                        <input id={`fc-p${i}-${q.key}`} type="text" inputMode={q.type === 'year' ? 'numeric' : undefined} maxLength={q.type === 'year' ? 4 : undefined} placeholder={q.type === 'year' ? '2020' : undefined} className="field" value={p[q.key] ?? ''} onChange={(e) => setPerson(i, q.key, q.type === 'year' ? e.target.value.replace(/\D/g, '') : e.target.value)} />
                      )}
                    </Question>
                  ))}
                </div>
              </fieldset>
            ))}
            {text('heard_from', 'How did you hear about C127?', { hint: 'List specific person’s name if applicable' })}
            <fieldset>
              <legend className="text-[15px] leading-snug">Commission 127 creates community by connecting foster, kinship, and adoptive families with experienced peers, supportive community care teams, local resources, and educational events focused on parenting, marriage, and spiritual encouragement. <strong>Which of the following would benefit you or your family?</strong></legend>
              <Checks options={SUPPORT} value={support} onChange={setSupport} />
            </fieldset>
            {text('profession', 'Your Profession and Company', { required: true })}
            {text('spouse_profession', 'Your Spouse’s Profession and Company (If Applicable)')}
            {text('favorite_meal', 'What is your go-to favorite family meal?')}
            {text('prayer', 'How can we specifically be praying for you?', { area: true })}
            {text('other', 'What else would be helpful for us to know about your family or situation?', { area: true })}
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
