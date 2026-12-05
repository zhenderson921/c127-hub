'use client';

import { supabaseBrowser } from '@/lib/supabase';

// Usage of the Live tool: which pages are opened and which buttons and filters
// are used. Only the person building the hub can read it (see the activity
// migration). What it must never hold: anything a person typed, or a family's
// or child's details. So a search is recorded as "searched", a filter as its
// name without the value chosen, a link as where it goes without its text, and
// anything inside an element marked data-private is left alone.

export type ActivityKind = 'visit' | 'page' | 'click' | 'search' | 'change' | 'error';
interface Row {
  at: string;
  session: string;
  kind: ActivityKind;
  page: string;
  record_id: string | null;
  label: string | null;
  detail: string | null;
  screen: string;
}

const ID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
const session = Math.random().toString(36).slice(2, 10);
let queue: Row[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
let started = false;
const lastSearch = new Map<string, number>();

/** A path with any record id taken out of it, and the id on its own. */
export function place(path: string): { page: string; recordId: string | null } {
  const id = path.match(ID)?.[0] ?? null;
  return { page: path.replace(ID, '[id]').split('?')[0], recordId: id };
}

/** Wording safe to keep: no numbers (counts change, and could be a phone), nothing that looks like an email. */
function tidy(text: string | null | undefined): string | null {
  const t = (text ?? '').replace(/\s+/g, ' ').trim();
  if (!t || t.includes('@')) return null;
  return t.replace(/\d+/g, '#').slice(0, 80);
}

async function flush() {
  timer = null;
  if (queue.length === 0) return;
  const rows = queue;
  queue = [];
  try {
    await supabaseBrowser()?.from('activity').insert(rows);
  } catch {
    /* Usage is never worth interrupting someone's work for. */
  }
}

export function track(kind: ActivityKind, label?: string | null, detail?: string | null) {
  if (!started || typeof window === 'undefined') return;
  const { page, recordId } = place(window.location.pathname);
  queue.push({ at: new Date().toISOString(), session, kind, page, record_id: recordId, label: label ?? null, detail: detail ? detail.slice(0, 300) : null, screen: `${window.innerWidth} x ${window.innerHeight}` });
  if (queue.length >= 25) void flush();
  else if (!timer) timer = setTimeout(flush, 4000);
}

/** What a form control is called on the page: its own label, never its value. */
function nameOf(el: HTMLElement): string | null {
  const id = el.getAttribute('id');
  const forLabel = id ? document.querySelector(`label[for="${CSS.escape(id)}"]`)?.textContent : null;
  return tidy(el.getAttribute('aria-label') ?? forLabel ?? el.getAttribute('placeholder') ?? el.closest('label')?.textContent);
}

/** Start listening. Called once, when a team member's Live tool has loaded. */
export function startTracking() {
  if (started || typeof window === 'undefined') return;
  started = true;
  track('visit');

  document.addEventListener(
    'click',
    (e) => {
      const hit = (e.target as HTMLElement | null)?.closest?.('button, [role="tab"], a[href], summary') as HTMLElement | null;
      if (!hit || hit.closest('[data-private]')) return;
      if (hit instanceof HTMLAnchorElement) {
        const url = new URL(hit.href, window.location.href);
        // Where an inside link goes says enough; its text is usually somebody's name.
        if (url.origin === window.location.origin) return track('click', `Link to ${place(url.pathname).page}`);
        return track('click', tidy(hit.textContent) ?? 'A link out of the hub');
      }
      // data-track names a button whose own words include what was picked, such as a filter chip.
      const label = tidy(hit.getAttribute('data-track') ?? hit.getAttribute('aria-label') ?? hit.textContent);
      if (label) track('click', label);
    },
    true,
  );
  document.addEventListener(
    'input',
    (e) => {
      const el = e.target as HTMLElement | null;
      if (!(el instanceof HTMLInputElement) || el.closest('[data-private]')) return;
      const name = nameOf(el);
      if (!name || !/search/i.test(name)) return;
      // One line per search box per minute, however much is typed. The words are not kept.
      const key = `${window.location.pathname}|${name}`;
      if (Date.now() - (lastSearch.get(key) ?? 0) < 60_000) return;
      lastSearch.set(key, Date.now());
      track('search', name);
    },
    true,
  );
  document.addEventListener(
    'change',
    (e) => {
      const el = e.target as HTMLElement | null;
      if (!el || el.closest('[data-private]')) return;
      const picks = el instanceof HTMLSelectElement || (el instanceof HTMLInputElement && ['checkbox', 'radio', 'date'].includes(el.type));
      if (!picks) return;
      const name = nameOf(el);
      if (name) track('change', name);
    },
    true,
  );
  window.addEventListener('error', (e) => track('error', 'The page broke', e.message));
  window.addEventListener('unhandledrejection', (e) => track('error', 'The page broke', String((e.reason as Error)?.message ?? e.reason)));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void flush();
  });
}
