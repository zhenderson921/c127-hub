'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase';

// The Promise Serves archive: C127's history from Promise Serves, kept in its own
// ps_* tables apart from the hub's records. Each person decides whether they see
// it; the choice is kept in their browser.

const KEY = 'c127.psShown';
const EVENT = 'c127-ps-shown';

function readShown(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'no';
  } catch {
    return true;
  }
}

/** Whether this person has Promise Serves history switched on (it starts on). */
export function usePsShown(): [boolean, (v: boolean) => void] {
  const [shown, setShownState] = useState(true);
  useEffect(() => {
    setShownState(readShown());
    const on = () => setShownState(readShown());
    window.addEventListener(EVENT, on);
    window.addEventListener('storage', on);
    return () => {
      window.removeEventListener(EVENT, on);
      window.removeEventListener('storage', on);
    };
  }, []);
  const setShown = useCallback((v: boolean) => {
    try {
      localStorage.setItem(KEY, v ? 'yes' : 'no');
    } catch {
      // Private windows: the switch still works for this page.
    }
    setShownState(v);
    window.dispatchEvent(new Event(EVENT));
  }, []);
  return [shown, setShown];
}

export interface PsMessage {
  id: string;
  kind: string;
  at: string | null;
  by: string | null;
  body: string | null;
}
export interface PsPersonHistory {
  people: { id: string; name: string; email: string | null; type: string | null; since: string | null }[];
  roles: { label: string; org: string; kind: 'church' | 'family'; churchId: string | null; familyId: string | null }[];
  teams: { label: string; team: string | null; stage: string | null; from: string | null; to: string | null; familyId: string | null; family: string | null }[];
  events: { kind: string | null; label: string; count: number; first: string | null; last: string | null }[];
  messages: PsMessage[];
}
export interface PsFamilyHistory {
  families: { id: string; name: string; status: string | null; since: string | null; closed: string | null; church: string | null }[];
  children: { name: string; type: string | null }[];
  notes: { at: string | null; note: string }[];
  teams: { id: string; team: string | null; stage: string | null; from: string | null; to: string | null; update: string | null; members: number; events: number }[];
  messages: PsMessage[];
}
export interface PsChurchHistory {
  linked: number;
  people: { psId: string; name: string; personId: string | null; labels: string[] }[];
  teams: { team: string | null; stage: string | null; from: string | null; to: string | null; familyId: string | null }[];
  messages: PsMessage[];
}

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const sb = supabaseBrowser();
  if (!sb) throw new Error('Not connected');
  const { data, error } = await sb.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}

export async function psIdsForPerson(personId: string): Promise<string[]> {
  const sb = supabaseBrowser();
  if (!sb) return [];
  const { data, error } = await sb.from('ps_people').select('id').eq('person_id', personId);
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => r.id as string);
}
export const personHistory = (ids: string[]) => rpc<PsPersonHistory>('ps_person_history', { ids });
export const familyHistory = (fid: string) => rpc<PsFamilyHistory>('ps_family_history', { fid });
export const churchHistory = (cid: string) => rpc<PsChurchHistory>('ps_church_history', { cid });

/** Every row of an archive table, a page at a time. */
export async function fetchAllPs<T>(table: string, columns: string): Promise<T[]> {
  const sb = supabaseBrowser();
  if (!sb) return [];
  const rows: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb.from(table).select(columns).range(from, from + 999);
    if (error) throw new Error(error.message);
    rows.push(...((data ?? []) as T[]));
    if (!data || data.length < 1000) return rows;
  }
}

const EVENT_KINDS: Record<string, string> = {
  meal_reg: 'Meals',
  meal_extra: 'Extra meals',
  need_babysitting: 'Babysitting',
  need_transportation: 'Transportation',
  need_service: 'Service needs',
  training: 'Trainings',
  birthday: 'Birthdays',
  anniversary: 'Anniversaries',
  awareness: 'Awareness events',
  family_other: 'Other family events',
  combined: 'Combined events',
  meet_greet: 'Meet and greets',
  launch: 'Launches',
  gathering: 'Gatherings',
};
export const eventKind = (k: string | null) => (k ? EVENT_KINDS[k] ?? k.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()) : 'Other');

const MESSAGE_KINDS: Record<string, string> = {
  to_people: 'Message',
  note_family: 'Family note',
  log_family: 'Family log',
  log_community: 'Care Community log',
  note_people: 'Note',
  log_people: 'Log',
  note_church: 'Church note',
  log_church: 'Church log',
  log_affiliate: 'Log',
};
export const messageKind = (k: string) => MESSAGE_KINDS[k] ?? 'Note';

/** A Promise Serves message body as plain text (they are often HTML). */
export function plainText(html: string | null): string {
  if (!html) return '';
  return html
    .replace(/<\s*(br|\/p|\/div|\/li|\/h\d)\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export const psDate = (v: string | null) => (v ? new Date(v).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '');
