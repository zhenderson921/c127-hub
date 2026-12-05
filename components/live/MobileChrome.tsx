'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { IconArchive, IconBack, IconChart, IconChat, IconCheckList, IconChevron, IconChurch, IconClock, IconFamily, IconFollowUp, IconInbox, IconKey, IconMap, IconMore, IconOut, IconPeople, IconRefresh, IconSearch, IconShield, IconToday, IconX } from '@/components/live/icons';
import { Sheet } from '@/components/live/Sheet';
import { churchLabel } from '@/lib/live/match';
import { useLive } from '@/lib/live/store';
import { isOutstanding, personName } from '@/lib/live/types';

// The Live tool on a phone: a slim bar on top with Back, Feedback and Search,
// and the five places people go most along the bottom. Everything else is
// under More. Computers keep the sidebar.

type Icon = (p: { className?: string }) => React.ReactNode;
const TABS: { href: string; label: string; icon: Icon }[] = [
  { href: '/live/today', label: 'Today', icon: IconToday },
  { href: '/live/experience', label: 'Follow-ups', icon: IconFollowUp },
  { href: '/live/families', label: 'Families', icon: IconFamily },
  { href: '/live/churches', label: 'Churches', icon: IconChurch },
];
const TITLES: Record<string, string> = {
  today: 'Today', experience: 'Follow-ups', families: 'Families', churches: 'Churches', people: 'People', map: 'Map', 'family-requests': 'Family requests',
  review: 'Data check', 'promise-serves': 'Promise Serves', users: 'Users', history: 'History', feedback: 'Feedback', usage: 'Usage', account: 'Your account',
};
/** Sections whose pages have a record under them, and what one is called. */
const RECORDS = ['people', 'families', 'churches'];

/** The pages walked through on this visit, so Back knows whether there is anywhere to go back to. */
const trail: string[] = [];

export function openFeedback() {
  window.dispatchEvent(new Event('c127:feedback'));
}

export function MobileTop() {
  const path = usePathname();
  const router = useRouter();
  const { people, families, churches } = useLive();
  const [, , section, id] = path.split('/');
  const [scrolled, setScrolled] = useState(false);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    // Landing on the page before the last one is a step back, by our button or the phone's own swipe.
    if (trail[trail.length - 1] !== path) {
      if (trail[trail.length - 2] === path) trail.pop();
      else trail.push(path);
    }
    setSearching(false);
  }, [path]);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 44);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [path]);

  const isRecord = !!id && RECORDS.includes(section);
  const title = !isRecord
    ? TITLES[section] ?? 'C127 Hub'
    : section === 'people'
      ? personName(people.find((p) => p.id === id)) || 'Person'
      : section === 'families'
        ? families.find((f) => f.id === id)?.name ?? 'Family'
        : (() => { const c = churches.find((x) => x.id === id); return c ? churchLabel(c) : 'Church'; })();
  // The browser's own Back when there is somewhere to go back to, so a list keeps its place; otherwise up to the list.
  const back = () => {
    if (trail.length > 1) router.back();
    else router.push(`/live/${section}`);
  };

  return (
    <>
      <header className="pt-safe sticky top-0 z-30 bg-ink text-white lg:hidden print:hidden">
        <div className="flex h-12 items-center gap-1 px-1.5">
          <div className="flex min-w-0 flex-1 items-center">
            {isRecord ? (
              <button onClick={back} aria-label={`Back to ${TITLES[section]}`} className="flex h-11 items-center gap-0.5 rounded-lg pl-1 pr-2.5 text-[15px] font-semibold text-white/90 active:bg-white/10">
                <IconBack className="h-6 w-6" />
                {!scrolled && TITLES[section]}
              </button>
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src="/brand/c127-logo-white.png" alt="Commission 127" className={`ml-2.5 h-7 w-auto transition-opacity ${scrolled ? 'opacity-0' : ''}`} />
            )}
          </div>
          <div aria-hidden className={`pointer-events-none absolute inset-x-24 truncate text-center font-display text-xl tracking-wider transition-opacity duration-200 ${scrolled ? 'opacity-100' : 'opacity-0'}`}>{title}</div>
          <button onClick={openFeedback} aria-label="Send feedback" className="flex h-11 w-11 items-center justify-center rounded-full text-white/85 active:bg-white/10"><IconChat /></button>
          <button onClick={() => setSearching(true)} aria-label="Search the hub" className="flex h-11 w-11 items-center justify-center rounded-full text-white/85 active:bg-white/10"><IconSearch /></button>
        </div>
      </header>
      {searching && <SearchEverything onClose={() => setSearching(false)} />}
    </>
  );
}

export function MobileTabs({ admin, builder, name, signOut }: { admin: boolean; builder: boolean; name: string; signOut: () => void }) {
  const path = usePathname();
  const { followUps, staff, profile, feedback, refresh } = useLive();
  const [more, setMore] = useState(false);
  const [typing, setTyping] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  useEffect(() => setMore(false), [path]);

  // The bar steps out of the way while the keyboard is up.
  useEffect(() => {
    const isText = (t: EventTarget | null) => t instanceof HTMLTextAreaElement || (t instanceof HTMLInputElement && !['checkbox', 'radio', 'button', 'submit', 'range', 'file'].includes(t.type)) || (t instanceof HTMLElement && t.isContentEditable);
    const on = (e: FocusEvent) => { if (isText(e.target)) setTyping(true); };
    const off = () => setTyping(false);
    document.addEventListener('focusin', on);
    document.addEventListener('focusout', off);
    return () => { document.removeEventListener('focusin', on); document.removeEventListener('focusout', off); };
  }, []);

  // The number on Follow-ups: guests of mine nobody has written to yet.
  const waiting = useMemo(() => {
    const me = staff.find((s) => s.id === profile?.coachId || (!!s.email && s.email === profile?.email?.toLowerCase()) || s.name.toLowerCase() === (profile?.fullName ?? '').toLowerCase())?.id;
    if (!me) return 0;
    return new Set(followUps.filter((f) => f.staffId === me && f.stage === 'To do').map((f) => f.responseId ?? f.id)).size;
  }, [followUps, staff, profile]);

  const inTab = TABS.some((t) => path.startsWith(t.href));
  const row = 'press flex min-h-[52px] w-full items-center gap-3.5 px-4 text-left text-[15px] font-semibold text-ink';
  const item = (href: string, label: string, Icon: Icon, badge?: number) => (
    <li key={href}>
      <Link href={href} className={row}>
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-light text-brand-deep"><Icon className="h-5 w-5" /></span>
        <span className="flex-1">{label}</span>
        {!!badge && <span className="num rounded-full bg-warn px-2 text-xs font-bold leading-5 text-white">{badge}</span>}
        <IconChevron className="h-4 w-4 text-ink-faint" />
      </Link>
    </li>
  );
  const group = 'divide-y divide-line overflow-hidden rounded-xl border border-line bg-white';

  return (
    <>
      <nav aria-label="Main" className={`fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 backdrop-blur transition-transform duration-200 lg:hidden print:hidden ${typing ? 'translate-y-full' : ''}`}>
        <ul className="pb-safe mx-auto grid max-w-xl grid-cols-5">
          {TABS.map((t) => {
            const on = path.startsWith(t.href);
            return (
              <li key={t.href}>
                <Link href={t.href} aria-current={on ? 'page' : undefined} className={`relative flex h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold active:opacity-60 ${on ? 'text-brand-dark' : 'text-ink-soft'}`}>
                  <t.icon className="h-6 w-6" />
                  {t.label}
                  {t.href === '/live/experience' && waiting > 0 && <span className="num absolute left-1/2 top-1 ml-2 rounded-full bg-warn px-1.5 text-[10px] font-bold leading-4 text-white" aria-label={`${waiting} waiting`}>{waiting}</span>}
                </Link>
              </li>
            );
          })}
          <li>
            <button onClick={() => setMore(true)} aria-haspopup="dialog" aria-expanded={more} className={`flex h-14 w-full flex-col items-center justify-center gap-0.5 text-[11px] font-semibold active:opacity-60 ${!inTab || more ? 'text-brand-dark' : 'text-ink-soft'}`}>
              <IconMore className="h-6 w-6" />
              More
            </button>
          </li>
        </ul>
      </nav>

      <Sheet open={more} onClose={() => setMore(false)} title="More">
        <div className="-mx-1 space-y-4">
          <ul className={group}>
            {item('/live/people', 'People', IconPeople)}
            {item('/live/family-requests', 'Family requests', IconInbox)}
            {item('/live/map', 'Map', IconMap)}
          </ul>
          <ul className={group}>
            {item('/live/review', 'Data check', IconCheckList)}
            {item('/live/promise-serves', 'Promise Serves', IconArchive)}
          </ul>
          {(admin || builder) && (
            <ul className={group}>
              {admin && item('/live/users', 'Users', IconShield)}
              {admin && item('/live/history', 'History', IconClock)}
              {builder && item('/live/feedback', 'Feedback', IconChat, feedback.filter(isOutstanding).length)}
              {builder && item('/live/usage', 'Usage', IconChart)}
            </ul>
          )}
          <ul className={group}>
            <li>
              <button
                className={row}
                disabled={refreshing}
                onClick={async () => { setRefreshing(true); await refresh(); setRefreshing(false); setMore(false); }}
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-paper text-ink-soft"><IconRefresh className={`h-5 w-5 ${refreshing ? 'animate-spin' : ''}`} /></span>
                <span className="flex-1">{refreshing ? 'Getting the latest…' : 'Get the latest changes'}</span>
              </button>
            </li>
            <li>
              <button className={row} onClick={() => { setMore(false); openFeedback(); }}>
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-paper text-ink-soft"><IconChat className="h-5 w-5" /></span>
                <span className="flex-1">Send feedback</span>
              </button>
            </li>
            <li>
              {/* A full page load on purpose: the two views keep separate data. */}
              <a href="/?view=prototype" className={row}>
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-paper text-ink-soft"><IconArchive className="h-5 w-5" /></span>
                <span className="flex-1">Open the Prototype</span>
                <span className="text-xs font-normal text-ink-soft">Sample data</span>
              </a>
            </li>
          </ul>
          <ul className={group}>
            <li className="px-4 py-3 text-sm text-ink-soft" data-private>Signed in as <span className="font-semibold text-ink">{name}</span></li>
            {item('/live/account', 'Your account and password', IconKey)}
            <li>
              <button className={`${row} text-alert`} onClick={signOut}>
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-alert-light text-alert"><IconOut className="h-5 w-5" /></span>
                Sign out
              </button>
            </li>
          </ul>
        </div>
      </Sheet>
    </>
  );
}

/** One search box over people, families and churches. Opens from the magnifying glass. */
function SearchEverything({ onClose }: { onClose: () => void }) {
  const { people, families, churches, members } = useLive();
  const [q, setQ] = useState('');
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    input.current?.focus();
    const prev = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    return () => { document.documentElement.style.overflow = prev; window.removeEventListener('keydown', esc); };
  }, [onClose]);

  const found = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return null;
    const digits = q.replace(/\D/g, '');
    const has = (text: string) => words.every((w) => text.includes(w));
    const churchName = new Map(churches.map((c) => [c.id, churchLabel(c)]));
    const adults = new Map<string, string[]>();
    const byId = new Map(people.map((p) => [p.id, p]));
    for (const m of members) adults.set(m.familyId, [...(adults.get(m.familyId) ?? []), byId.get(m.personId)?.firstName ?? '']);
    const top = <T,>(list: T[]) => ({ list: list.slice(0, 8), more: Math.max(0, list.length - 8) });
    return {
      people: top(people.filter((p) => has(`${personName(p)} ${p.email}`.toLowerCase()) || (digits.length >= 4 && p.phone.replace(/\D/g, '').includes(digits))).map((p) => ({ id: p.id, name: personName(p) || 'Unnamed', sub: [p.homeChurchId ? churchName.get(p.homeChurchId) : '', p.city].filter(Boolean).join(' · ') }))),
      families: top(families.filter((f) => has(`${f.name} ${(adults.get(f.id) ?? []).join(' ')}`.toLowerCase())).map((f) => ({ id: f.id, name: f.name, sub: [(adults.get(f.id) ?? []).filter(Boolean).join(' & '), f.city].filter(Boolean).join(' · ') }))),
      churches: top(churches.filter((c) => has(`${c.name} ${c.campus} ${c.city}`.toLowerCase())).map((c) => ({ id: c.id, name: churchLabel(c), sub: [c.status, c.city].filter(Boolean).join(' · ') }))),
    };
  }, [q, people, families, churches, members]);

  const section = (label: string, base: string, Icon: Icon, r: { list: { id: string; name: string; sub: string }[]; more: number }) =>
    r.list.length > 0 && (
      <section>
        <h2 className="px-4 pb-1 pt-4 text-xs font-semibold uppercase tracking-widest text-ink-soft">{label}</h2>
        <ul className="divide-y divide-line border-y border-line bg-white">
          {r.list.map((x) => (
            <li key={x.id}>
              <Link href={`${base}/${x.id}`} onClick={onClose} className="press flex min-h-[56px] items-center gap-3 px-4 py-2">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-light text-brand-deep"><Icon className="h-5 w-5" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold">{x.name}</span>
                  {x.sub && <span className="block truncate text-xs text-ink-soft">{x.sub}</span>}
                </span>
                <IconChevron className="h-4 w-4 shrink-0 text-ink-faint" />
              </Link>
            </li>
          ))}
        </ul>
        {r.more > 0 && <p className="px-4 pt-1.5 text-xs text-ink-soft">and {r.more} more. Keep typing to narrow it down.</p>}
      </section>
    );
  const nothing = found && !found.people.list.length && !found.families.list.length && !found.churches.list.length;

  return (
    <div role="dialog" aria-modal="true" aria-label="Search the hub" className="anim-fade fixed inset-0 z-50 flex flex-col bg-paper lg:hidden">
      <div className="pt-safe bg-ink">
        <div className="flex h-14 items-center gap-2 px-3">
          <div className="relative flex-1">
            <IconSearch className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-faint" />
            <input
              ref={input}
              type="text"
              inputMode="search"
              enterKeyHint="search"
              autoComplete="off"
              autoCorrect="off"
              aria-label="Search people, families and churches"
              placeholder="People, families, churches"
              className="h-10 w-full rounded-xl bg-white pl-10 pr-9 text-[16px] text-ink placeholder:text-ink-faint focus:outline-none"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            {q && <button aria-label="Clear the search" onClick={() => { setQ(''); input.current?.focus(); }} className="absolute right-1 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center text-ink-faint"><IconX className="h-4 w-4" /></button>}
          </div>
          <button onClick={onClose} className="h-10 px-2 text-[15px] font-semibold text-white">Cancel</button>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-10" data-private>
        {!found && <p className="px-6 pt-10 text-center text-sm text-ink-soft">Search by name, email or phone number. It looks through every person, family and church at once.</p>}
        {nothing && <p className="px-6 pt-10 text-center text-sm text-ink-soft">Nothing matches that.</p>}
        {found && section('Families', '/live/families', IconFamily, found.families)}
        {found && section('People', '/live/people', IconPeople, found.people)}
        {found && section('Churches', '/live/churches', IconChurch, found.churches)}
      </div>
    </div>
  );
}
