'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ChurchLink, PersonLink } from '@/components/live/links';
import { Badge, Row } from '@/components/ui';
import { IconMail, IconMessage, IconPhone } from '@/components/live/icons';
import { toHtml, toPlain } from '@/lib/live/followup';
import { isOpen, planFor, stageName, todayIso, type Guest } from '@/lib/live/guests';
import { useIsMobile } from '@/lib/live/mobile';
import { useLive } from '@/lib/live/store';
import { METHODS, QUEUES, STAGES, type Method, type Queue, type Stage, type Track } from '@/lib/live/types';
import { fmtDateLong } from '@/lib/util';

export const trackTone = (t: Track | undefined) => (t === 'Give' ? 'good' : t === 'Already involved' || t === 'No follow-up' ? 'gray' : t === 'Pray' ? 'brand' : 'warn');
export const stageTone = (s: Stage) => (s === 'To do' ? 'warn' : s === 'Step taken' ? 'good' : s === 'Not needed' ? 'gray' : 'brand');

const REMIND = [
  { label: 'No reminder', days: 0 },
  { label: 'In 3 days', days: 3 },
  { label: 'In a week', days: 7 },
  { label: 'In 2 weeks', days: 14 },
  { label: 'In a month', days: 30 },
  { label: 'On a date…', days: -1 },
];
const addDays = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Copy formatted text, so links paste into Gmail as words. Falls back to plain text. */
async function copyRich(html: string, plain: string): Promise<boolean> {
  try {
    if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
      await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([plain], { type: 'text/plain' }) })]);
      return true;
    }
    await navigator.clipboard.writeText(plain);
    return true;
  } catch {
    return false;
  }
}

export function GuestDetail({ guest, onNext }: { guest: Guest; onNext?: () => void }) {
  const { staff, settings, profile, logContact, updateFollowUp, updateFollowUps } = useLive();
  const plan = useMemo(() => planFor(guest, settings), [guest, settings]);
  const [subject, setSubject] = useState(plan.email.subject);
  const [text, setText] = useState(plan.email.text);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState('');
  const [method, setMethod] = useState<Method>('Email');
  const [note, setNote] = useState('');
  const [remind, setRemind] = useState(0);
  const [remindDate, setRemindDate] = useState('');
  const [busy, setBusy] = useState(false);
  const mobile = useIsMobile();
  const html = useMemo(() => toHtml(plan.email), [plan]);

  // The email starts as the draft and is theirs to change, links and all.
  useEffect(() => {
    if (bodyRef.current) bodyRef.current.innerHTML = html;
  }, [html]);

  const current = () => {
    const el = bodyRef.current;
    return { html: el?.innerHTML ?? html, plain: el?.innerText ?? toPlain(plan.email) };
  };
  const flash = (what: string) => {
    setCopied(what);
    setTimeout(() => setCopied(''), 2500);
  };
  const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(guest.email)}${plan.cc.length ? `&cc=${encodeURIComponent(plan.cc.join(','))}` : ''}&su=${encodeURIComponent(subject)}`;
  const isMine = !!plan.sender && (plan.sender.id === profile?.coachId || plan.sender.email === profile?.email?.toLowerCase() || plan.sender.name.toLowerCase() === profile?.fullName?.toLowerCase());
  const remindOn = remind === -1 ? remindDate : remind > 0 ? addDays(remind) : '';

  async function logIt(next: boolean) {
    setBusy(true);
    const c = current();
    const tracks = plan.covers.map((t) => t.step?.track).filter(Boolean).join(', ');
    const ok = guest.personId
      ? await logContact({
          personId: guest.personId, method, reached: method !== 'Voicemail',
          summary: `Experience follow-up${tracks ? ` (${tracks})` : ''}${note.trim() ? `: ${note.trim()}` : ''}`,
          subject: method === 'Email' ? subject : '',
          body: method === 'Email' ? c.plain : method === 'Text' ? text : '',
        })
      : true;
    if (ok) {
      // A thank-you that needs nothing more closes; anything else moves to Reached out.
      const closing = plan.covers.filter((t) => t.step?.onlyAlone && isOpen(t.f.stage));
      const moving = plan.covers.filter((t) => !t.step?.onlyAlone && isOpen(t.f.stage));
      await updateFollowUps(closing.map((t) => t.f.id), { stage: 'Not needed', remindOn: '' });
      await updateFollowUps(
        moving.map((t) => t.f.id),
        { ...(moving.some((t) => t.f.stage === 'To do') ? { stage: 'Reached out' as Stage } : {}), ...(remindOn ? { remindOn } : {}) },
      );
    }
    setBusy(false);
    if (ok) {
      setNote('');
      if (next && onNext) onNext();
    }
  }

  return (
    <>
      <div className="mb-3 flex flex-wrap gap-1.5">
        {guest.catchUp && <Badge tone="gray">Catch-up</Badge>}
        {guest.tracks.map((t) => <Badge key={t} tone={trackTone(t)}>{t}</Badge>)}
      </div>
      {mobile && (guest.phone || guest.email) && (
        <div className="mb-3 grid grid-cols-3 gap-2" data-private>
          {guest.phone && <a className="flex h-14 flex-col items-center justify-center gap-0.5 rounded-xl bg-brand-light text-xs font-semibold text-brand-deep active:bg-brand-mid" href={`tel:${guest.phone}`} onClick={() => setMethod('Call')}><IconPhone className="h-5 w-5" />Call</a>}
          {guest.phone && <a className="flex h-14 flex-col items-center justify-center gap-0.5 rounded-xl bg-brand-light text-xs font-semibold text-brand-deep active:bg-brand-mid" href="#gd-text" onClick={(e) => { e.preventDefault(); document.getElementById('gd-text')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }}><IconMessage className="h-5 w-5" />Text</a>}
          {guest.email && <a className="flex h-14 flex-col items-center justify-center gap-0.5 rounded-xl bg-brand-light text-xs font-semibold text-brand-deep active:bg-brand-mid" href="#gd-subject" onClick={(e) => { e.preventDefault(); document.getElementById('gd-subject')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}><IconMail className="h-5 w-5" />Email</a>}
        </div>
      )}
      <Row label="Guest">{guest.personId ? <PersonLink id={guest.personId}>{guest.name}</PersonLink> : guest.name}</Row>
      {guest.email && <Row label="Email"><span data-private>{guest.email}</span></Row>}
      {guest.phone && <Row label="Phone"><a data-private className="underline" href={`tel:${guest.phone}`}>{guest.phone}</a></Row>}
      <Row label="Church">{guest.church ? <ChurchLink id={guest.church.id}>{guest.churchText}</ChurchLink> : guest.churchText ? <>&ldquo;{guest.churchText}&rdquo; <span className="text-warn">(to confirm on Data check)</span></> : 'Not given'}</Row>
      <Row label="Answered">{fmtDateLong(guest.answered)}</Row>
      {(guest.returning.earlierAnswers.length > 0 || guest.returning.roles.length > 0 || guest.returning.contactsBefore > 0) && (
        <div className="mt-3 rounded-md border border-brand-mid bg-brand-light p-3 text-sm">
          <div className="font-semibold">Already known to C127</div>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            {guest.returning.roles.length > 0 && <li>{guest.returning.roles.join(', ')}</li>}
            {guest.returning.earlierAnswers.length > 0 && <li>Answered My Next Steps before, on {guest.returning.earlierAnswers.map((t) => fmtDateLong(new Date(t).getTime())).join(', ')}</li>}
            {guest.returning.contactsBefore > 0 && <li>{guest.returning.contactsBefore} {guest.returning.contactsBefore === 1 ? 'contact' : 'contacts'} logged before this answer</li>}
          </ul>
          {guest.personId && <p className="mt-1 text-xs text-ink-soft">Their full history is on <PersonLink id={guest.personId}>their page</PersonLink>.</p>}
        </div>
      )}

      {guest.contactsSince.length > 0 && (
        <div className="mt-4 rounded-md border border-warn bg-warn-light/60 p-3 text-sm">
          <div className="font-semibold">Already in touch since they answered</div>
          <ul className="mt-1 space-y-0.5">
            {guest.contactsSince.slice(0, 4).map((i) => (
              <li key={i.id}>{fmtDateLong(new Date(i.at).getTime())}: {i.method}{i.loggedByName ? ` by ${i.loggedByName}` : ''}{i.subject ? `, "${i.subject}"` : ''}</li>
            ))}
          </ul>
          <p className="mt-1 text-xs text-ink-soft">Check before sending, so they don&rsquo;t get the same thing twice.</p>
        </div>
      )}

      <div className="mt-5">
        <h3 className="text-sm font-bold">Their follow-ups</h3>
        <p className="mt-0.5 text-xs text-ink-soft">Change who owns a follow-up, or its stage, right here. The email&rsquo;s sender and copy update to match.</p>
        <ul className="mt-2 divide-y divide-line rounded-md border border-line">
          {guest.tasks.map((t) => {
            const assigned = t.f.staffId ?? (t.f.queue ? `q:${t.f.queue}` : '');
            return (
              <li key={t.f.id} className="grid gap-2 p-2.5 sm:grid-cols-[minmax(0,1fr)_auto]">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5"><Badge tone={trackTone(t.step?.track)}>{t.step?.track ?? 'Follow up'}</Badge><span className="text-sm">{t.f.title}</span></div>
                  {t.f.remindOn && isOpen(t.f.stage) && <div className={`mt-1 text-xs ${t.f.remindOn <= todayIso() ? 'font-semibold text-warn' : 'text-ink-soft'}`}>Reminder {fmtDateLong(new Date(`${t.f.remindOn}T12:00:00`).getTime())}</div>}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <select aria-label="Owner" title="Who owns this follow-up" className="field py-1 lg:text-xs" value={assigned} onChange={(e) => {
                    const v = e.target.value;
                    updateFollowUp(t.f.id, v.startsWith('q:') ? { queue: v.slice(2) as Queue, staffId: null } : { staffId: v, queue: null });
                  }}>
                    <optgroup label="Shared queues">{QUEUES.map((x) => <option key={x} value={`q:${x}`}>{x} queue</option>)}</optgroup>
                    <optgroup label="People">{staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</optgroup>
                  </select>
                  <select aria-label="Stage" className="field py-1 lg:text-xs" value={t.f.stage} onChange={(e) => updateFollowUp(t.f.id, { stage: e.target.value as Stage })}>
                    {STAGES.map((s) => <option key={s} value={s}>{stageName(s)}</option>)}
                  </select>
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      {guest.response && (guest.response.wallWords || guest.response.feeling || guest.response.comments || guest.response.describes.length > 0) && (
        <div className="mt-5 text-sm">
          <h3 className="font-bold">What they told us</h3>
          {guest.response.wallWords && <p className="mt-1"><span className="text-ink-soft">Wrote on the wall:</span> {guest.response.wallWords}</p>}
          {guest.response.feeling && <p className="mt-1"><span className="text-ink-soft">Afterwards:</span> {guest.response.feeling}</p>}
          {guest.response.comments && <p className="mt-1"><span className="text-ink-soft">Anything else:</span> {guest.response.comments}</p>}
          {guest.response.social && <p className="mt-1"><span className="text-ink-soft">Social:</span> {guest.response.social}</p>}
          {guest.response.describes.length > 0 && <p className="mt-1"><span className="text-ink-soft">Describes themselves as:</span> {guest.response.describes.join(', ')}</p>}
        </div>
      )}

      <div className="mt-6">
        <h3 className="text-sm font-bold">The email</h3>
        <p className="mt-0.5 text-xs text-ink-soft">
          From <strong>{plan.senderLabel}</strong>{plan.ccNames.length > 0 && <>, copying <strong>{plan.ccNames.join(', ')}</strong></>}
          {plan.cc.length < plan.ccNames.length && <span className="text-warn"> (no email saved for them; add it in Settings)</span>}
          {!isMine && plan.sender && <span> &middot; this one is {plan.sender.name.split(' ')[0]}&rsquo;s to send</span>}
        </p>
        {plan.separate.length > 0 && <p className="mt-1 text-xs text-ink-soft">{plan.separate.map((t) => t.ownerLabel).join(', ')} follows up on giving separately.</p>}
        {plan.email.missing.length > 0 && (
          <p className="mt-2 rounded-md border border-warn bg-warn-light/60 px-3 py-2 text-xs">Not set yet, so left out of the email: {plan.email.missing.join(', ')}. Add {plan.email.missing.length === 1 ? 'it' : 'them'} on the Settings tab.</p>
        )}
        <label htmlFor="gd-subject" className="label mt-3">Subject</label>
        <input id="gd-subject" className="field" value={subject} onChange={(e) => setSubject(e.target.value)} />
        <div className="label mt-3" id="gd-body-label">Message (you can change anything)</div>
        <div
          ref={bodyRef}
          aria-labelledby="gd-body-label"
          role="textbox"
          aria-multiline="true"
          contentEditable
          suppressContentEditableWarning
          data-private
          className="field max-h-[22rem] min-h-[10rem] overflow-y-auto text-sm leading-relaxed [&_a]:text-brand-dark [&_a]:underline [&_p]:mb-3"
        />
        <div className="mt-2 grid grid-cols-2 gap-2">
          <a
            className={`btn-primary text-center ${guest.email ? '' : 'pointer-events-none opacity-50'}`}
            aria-disabled={!guest.email}
            href={guest.email ? gmailUrl : undefined}
            target="_blank"
            rel="noreferrer"
            onClick={async () => {
              setMethod('Email');
              const c = current();
              if (await copyRich(c.html, c.plain)) flash('gmail');
            }}
            title="Opens a new Gmail message to them, with the copy and subject filled in, and copies the message so you can paste it"
          >
            Open in Gmail
          </a>
          <button
            className="btn-ghost"
            onClick={async () => {
              const c = current();
              if (await copyRich(c.html, c.plain)) flash('copy');
            }}
          >
            {copied === 'copy' ? 'Copied' : 'Copy the message'}
          </button>
        </div>
        {copied === 'gmail' && <p className="mt-1.5 rounded-md bg-brand-light px-3 py-2 text-xs font-semibold text-brand-deep">{mobile ? 'The message is copied. In the Gmail message, press and hold where the message goes, then tap Paste.' : 'The message is copied. Click into the Gmail message and paste it (⌘V on a Mac, Ctrl+V on Windows).'}</p>}
        <a
          className={`mt-2 block py-2 text-center text-sm font-semibold text-brand-dark underline lg:py-0 lg:text-xs ${guest.email ? '' : 'pointer-events-none opacity-50'}`}
          href={guest.email ? `mailto:${encodeURIComponent(guest.email)}?${plan.cc.length ? `cc=${encodeURIComponent(plan.cc.join(','))}&` : ''}subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(current().plain)}` : undefined}
          onClick={() => setMethod('Email')}
        >
          Or open it in my mail app, as plain text
        </a>
        {!guest.email && <p className="mt-1 text-xs text-ink-soft">No email address on this guest&rsquo;s record.</p>}

        <label htmlFor="gd-text" className="label mt-4">Text message</label>
        <textarea id="gd-text" className="field" rows={3} value={text} onChange={(e) => setText(e.target.value)} />
        <a
          className={`btn-ghost mt-2 block text-center ${guest.phone ? '' : 'pointer-events-none opacity-50'}`}
          aria-disabled={!guest.phone}
          href={guest.phone ? `sms:${guest.phone.replace(/[^\d+]/g, '')}?&body=${encodeURIComponent(text)}` : undefined}
          onClick={() => setMethod('Text')}
        >
          Open in Messages
        </a>
      </div>

      <div className="mt-6 rounded-md border border-line bg-paper p-3">
        <h3 className="text-sm font-bold">When you have sent it</h3>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <div>
            <label htmlFor="gd-method" className="label">How</label>
            <select id="gd-method" className="field" value={method} onChange={(e) => setMethod(e.target.value as Method)}>
              {METHODS.map((m) => <option key={m}>{m}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="gd-remind" className="label">Remind me</label>
            <select id="gd-remind" className="field" value={remind} onChange={(e) => setRemind(Number(e.target.value))}>
              {REMIND.map((r) => <option key={r.days} value={r.days}>{r.label}</option>)}
            </select>
          </div>
          {remind === -1 && (
            <div className="col-span-2">
              <label htmlFor="gd-remind-date" className="label">Remind me on</label>
              <input id="gd-remind-date" type="date" className="field" min={todayIso()} value={remindDate} onChange={(e) => setRemindDate(e.target.value)} />
            </div>
          )}
          <div className="col-span-2">
            <label htmlFor="gd-note" className="label">Note (optional)</label>
            <input id="gd-note" className="field" value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
        </div>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          <button className="btn-primary" disabled={busy || (remind === -1 && !remindDate)} onClick={() => logIt(false)}>{busy ? 'Saving…' : 'Log it and move this on'}</button>
          {onNext && <button className="btn-ghost" disabled={busy || (remind === -1 && !remindDate)} onClick={() => logIt(true)}>Log it and open the next guest</button>}
        </div>
        <p className="mt-1.5 text-xs text-ink-soft">
          This goes on the guest&rsquo;s contact log with the message, and moves {plan.covers.length === 1 ? 'their follow-up' : `their ${plan.covers.length} follow-ups`} on. A thank-you that needs nothing more is closed.
        </p>
      </div>
    </>
  );
}
