'use client';

import { useEffect, useState } from 'react';
import { IconPlus } from '@/components/live/icons';
import { Sheet } from '@/components/live/Sheet';
import { Badge } from '@/components/ui';
import { useIsMobile } from '@/lib/live/mobile';
import { useLive } from '@/lib/live/store';
import { METHODS, type Interaction, type Method } from '@/lib/live/types';
import { ago, fmtDateLong } from '@/lib/util';

/** Methods where you did not actually speak with anyone. */
const NOT_REACHED: Method[] = ['Voicemail'];

/**
 * The one contact log. A contact is typed once here and shows on the family or
 * church it is about, in place of the monthly spreadsheet columns.
 *
 * On a phone the form is a sheet, opened by the round button that floats over
 * the page or by "Log a contact" above the history. It also opens by itself
 * when someone comes back from a call, text or email started from the page.
 */
export function ContactLog({ about, entries }: { about: { familyId?: string; churchId?: string; personId?: string }; entries: Interaction[] }) {
  const { logContact, userNames } = useLive();
  const [method, setMethod] = useState<Method>('Call');
  const [reached, setReached] = useState(true);
  const [summary, setSummary] = useState('');
  const [busy, setBusy] = useState(false);
  const [all, setAll] = useState(false);
  const [shownMessage, setShownMessage] = useState<string | null>(null);
  const mobile = useIsMobile();
  const [open, setOpen] = useState(false);

  const pick = (m: Method) => {
    setMethod(m);
    setReached(!NOT_REACHED.includes(m));
  };
  useEffect(() => {
    const ask = (e: Event) => {
      const m = (e as CustomEvent<{ method?: Method }>).detail?.method;
      if (m) pick(m);
      setOpen(true);
    };
    window.addEventListener('c127:log', ask);
    return () => window.removeEventListener('c127:log', ask);
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const ok = await logContact({ ...about, method, reached, summary });
    setBusy(false);
    if (ok) {
      setSummary('');
      setOpen(false);
    }
  }

  const shown = all ? entries : entries.slice(0, 5);
  return (
    <div className="mt-6">
      <h3 className="text-sm font-bold">Contact log</h3>
      {mobile ? (
        <>
          <button type="button" className="btn-primary mt-2 w-full rounded-xl" onClick={() => setOpen(true)}><IconPlus className="h-5 w-5" />Log a contact</button>
          <button type="button" aria-label="Log a contact" onClick={() => setOpen(true)} className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] right-4 z-20 flex h-14 w-14 items-center justify-center rounded-full bg-brand text-white shadow-xl ring-4 ring-white/70 active:scale-95 active:bg-brand-dark print:hidden">
            <IconPlus className="h-7 w-7" />
          </button>
          <Sheet open={open} onClose={() => setOpen(false)} title="Log a contact">
            <form onSubmit={submit}>
              <div className="label" id="cl-how">How</div>
              <div role="radiogroup" aria-labelledby="cl-how" className="flex flex-wrap gap-2">
                {METHODS.map((m) => (
                  <button key={m} type="button" role="radio" aria-checked={method === m} onClick={() => pick(m)} className={`h-10 rounded-full border px-4 text-sm font-semibold active:scale-[0.97] ${method === m ? 'border-brand bg-brand text-white' : 'border-line bg-white text-ink'}`}>
                    {m}
                  </button>
                ))}
              </div>
              <label className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-line px-3.5 py-2 text-[15px] font-semibold">
                We connected
                <input type="checkbox" checked={reached} onChange={(e) => setReached(e.target.checked)} />
              </label>
              <p className="mt-1 text-xs text-ink-soft">Leave this off for a voicemail or a message nobody has answered yet.</p>
              <label htmlFor="cl-note-m" className="label mt-4">What happened</label>
              <textarea id="cl-note-m" className="field" rows={3} value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="A sentence or two is plenty" />
              <button type="submit" disabled={busy} className="btn-primary mt-3 w-full rounded-xl py-3 text-base">{busy ? 'Saving…' : 'Log this contact'}</button>
            </form>
          </Sheet>
        </>
      ) : (
      <form onSubmit={submit} className="mt-2 rounded-md border border-line bg-paper p-3">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="cl-method" className="label">How</label>
              <select
                id="cl-method"
                className="field"
                value={method}
                onChange={(e) => pick(e.target.value as Method)}
              >
                {METHODS.map((m) => <option key={m}>{m}</option>)}
              </select>
            </div>
            <label className="flex items-end gap-2 pb-2 text-sm">
              <input type="checkbox" checked={reached} onChange={(e) => setReached(e.target.checked)} />
              We connected
            </label>
          </div>
          <label htmlFor="cl-note" className="label mt-2">What happened</label>
          <textarea id="cl-note" className="field" rows={2} value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="A sentence or two is plenty" />
          <button type="submit" disabled={busy} className="btn-primary mt-2 w-full">{busy ? 'Saving…' : 'Log this contact'}</button>
        </form>
      )}

      {entries.length === 0 ? (
        <p className="mt-3 text-sm text-ink-soft">Nothing logged yet.</p>
      ) : (
        <ul className="mt-3 divide-y divide-line">
          {shown.map((i) => (
            <li key={i.id} className="py-2 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold">
                  {i.method} <span className="font-normal text-ink-soft" title={fmtDateLong(new Date(i.at).getTime())}>· {ago(new Date(i.at).getTime())}</span>
                </span>
                {!i.reached && <Badge tone="warn">No answer yet</Badge>}
              </div>
              {i.summary && <p className="mt-0.5 whitespace-pre-wrap text-ink">{i.summary}</p>}
              {i.body && (
                <>
                  <button className="mt-0.5 text-xs font-semibold text-brand-dark underline" aria-expanded={shownMessage === i.id} onClick={() => setShownMessage(shownMessage === i.id ? null : i.id)}>
                    {shownMessage === i.id ? 'Hide what was sent' : 'Show what was sent'}
                  </button>
                  {shownMessage === i.id && (
                    <div className="mt-1 rounded-md border border-line bg-paper p-2">
                      {i.subject && <p className="font-semibold">{i.subject}</p>}
                      <p className="whitespace-pre-wrap">{i.body}</p>
                    </div>
                  )}
                </>
              )}
              {(i.loggedByName || (i.loggedBy && userNames[i.loggedBy])) && <p className="mt-0.5 text-xs text-ink-soft">Logged by {i.loggedByName || userNames[i.loggedBy!]}</p>}
            </li>
          ))}
        </ul>
      )}
      {entries.length > 5 && (
        <button className="mt-1 text-xs font-semibold text-brand-dark underline" onClick={() => setAll((a) => !a)}>
          {all ? 'Show fewer' : `Show all ${entries.length}`}
        </button>
      )}
    </div>
  );
}

/** The most recent time someone actually connected, and the most recent attempt. */
export function lastContact(entries: Interaction[]): { reached: number | null; attempt: number | null } {
  let reached: number | null = null;
  let attempt: number | null = null;
  for (const i of entries) {
    const t = new Date(i.at).getTime();
    if (attempt === null || t > attempt) attempt = t;
    if (i.reached && (reached === null || t > reached)) reached = t;
  }
  return { reached, attempt };
}
