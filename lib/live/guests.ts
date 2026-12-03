// Experience guests, each with the follow-ups made from their answer. The
// database keeps one follow-up per kind of next step (so each can have its own
// owner and stage); the screens show one guest with their follow-ups under it,
// and one email that covers them all.

import { buildEmail, emailSettings, PART_OF, type Email, type Part, type Who } from './followup';
import { churchLabel } from './match';
import { personName, SERVING_STATUSES, STAGES, type Church, type FollowUp, type Interaction, type LiveData, type NextStep, type Response, type Stage, type Staff, type Track } from './types';

export const ms = (iso: string) => new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).getTime();

export const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** What the board calls each stage. "Not needed" shows as Closed. */
export const stageName = (s: Stage) => (s === 'Not needed' ? 'Closed' : s);
export const BOARD_COLUMNS = ['To do', 'Reached out', 'Responded', 'Step taken', 'Closed'] as const;
export const columnStage = (c: string): Stage => (c === 'Closed' ? 'Not needed' : (c as Stage));
const OPEN: Stage[] = ['To do', 'Reached out', 'Responded'];
export const isOpen = (s: Stage) => OPEN.includes(s);

export interface Task {
  f: FollowUp;
  step: NextStep | undefined;
  owner: Staff | undefined;
  ownerLabel: string;
}

export interface Guest {
  key: string;
  response: Response | undefined;
  personId: string | null;
  name: string;
  first: string;
  email: string;
  phone: string;
  church: Church | undefined;
  /** The church as shown: matched name, or what they typed. */
  churchText: string;
  /** Every kind of next step they ticked, whether or not it made a follow-up. */
  tracks: Track[];
  tasks: Task[];
  answered: number;
  catchUp: boolean;
  /** Contacts logged with them since they answered. */
  contactsSince: Interaction[];
  /** Already known before they answered: earlier answers, and their other ties to C127. */
  returning: { earlierAnswers: string[]; contactsBefore: number; roles: string[] };
}

export function buildGuests(d: Pick<LiveData, 'followUps' | 'responses' | 'nextSteps' | 'people' | 'churches' | 'staff' | 'interactions' | 'settings'> & Partial<Pick<LiveData, 'roles'>>): Guest[] {
  const stepByKey = new Map(d.nextSteps.map((n) => [n.key, n]));
  const responseById = new Map(d.responses.map((r) => [r.id, r]));
  const personById = new Map(d.people.map((p) => [p.id, p]));
  const churchById = new Map(d.churches.map((c) => [c.id, c]));
  const staffById = new Map(d.staff.map((s) => [s.id, s]));
  const cutoff = d.settings.catch_up_before ? ms(d.settings.catch_up_before) : 0;
  const contactsByPerson = new Map<string, Interaction[]>();
  for (const i of d.interactions) if (i.personId) contactsByPerson.set(i.personId, [...(contactsByPerson.get(i.personId) ?? []), i]);
  const answersByPerson = new Map<string, string[]>();
  for (const r of d.responses) if (r.personId) answersByPerson.set(r.personId, [...(answersByPerson.get(r.personId) ?? []), r.submittedAt]);
  const rolesByPerson = new Map<string, string[]>();
  for (const r of d.roles ?? []) rolesByPerson.set(r.personId, [...new Set([...(rolesByPerson.get(r.personId) ?? []), r.role])]);

  const groups = new Map<string, FollowUp[]>();
  for (const f of d.followUps) {
    const k = f.responseId ?? `task:${f.id}`;
    groups.set(k, [...(groups.get(k) ?? []), f]);
  }
  return [...groups].map(([key, fs]) => {
    const response = fs[0].responseId ? responseById.get(fs[0].responseId) : undefined;
    const personId = fs[0].personId ?? response?.personId ?? null;
    const person = personId ? personById.get(personId) : undefined;
    const churchId = fs.find((f) => f.churchId)?.churchId ?? response?.churchId ?? null;
    const church = churchId ? churchById.get(churchId) : undefined;
    const tasks: Task[] = fs
      .map((f) => {
        const owner = f.staffId ? staffById.get(f.staffId) : undefined;
        return { f, step: f.nextStepKey ? stepByKey.get(f.nextStepKey) : undefined, owner, ownerLabel: owner ? owner.name : f.queue ? `${f.queue} queue` : 'Nobody' };
      })
      .sort((a, b) => (a.step?.sort ?? 999) - (b.step?.sort ?? 999));
    const answered = response ? ms(response.submittedAt) : ms(fs[0].dueOn);
    const ticked = response?.nextSteps ?? fs.map((f) => f.nextStepKey ?? '');
    const tracks = [...new Set(ticked.map((k) => stepByKey.get(k)?.track).filter((t): t is Track => !!t))];
    return {
      key,
      response,
      personId,
      name: personName(person) || fs[0].about || `${response?.firstName ?? ''} ${response?.lastName ?? ''}`.trim() || 'Guest',
      first: person?.firstName || response?.firstName || '',
      email: person?.email || response?.email || '',
      phone: person?.phone || response?.phone || '',
      church,
      churchText: church ? churchLabel(church) : response?.homeChurchText ?? '',
      tracks,
      tasks,
      answered,
      catchUp: cutoff > 0 && answered < cutoff,
      contactsSince: personId ? (contactsByPerson.get(personId) ?? []).filter((i) => ms(i.at) >= answered - 60_000) : [],
      returning: {
        earlierAnswers: personId ? (answersByPerson.get(personId) ?? []).filter((t) => ms(t) < answered - 60_000).sort() : [],
        contactsBefore: personId ? (contactsByPerson.get(personId) ?? []).filter((i) => ms(i.at) < answered - 60_000).length : 0,
        roles: personId ? rolesByPerson.get(personId) ?? [] : [],
      },
    };
  });
}

/** Where a guest sits on the board: their least-advanced open follow-up, else Step taken, else Closed. */
export function guestStage(tasks: Task[]): Stage {
  const open = tasks.filter((t) => isOpen(t.f.stage));
  if (open.length) return open.map((t) => t.f.stage).sort((a, b) => STAGES.indexOf(a) - STAGES.indexOf(b))[0];
  return tasks.some((t) => t.f.stage === 'Step taken') ? 'Step taken' : 'Not needed';
}

export const reminderDue = (tasks: Task[], today = todayIso()) => tasks.some((t) => t.f.remindOn && t.f.remindOn <= today && isOpen(t.f.stage));

const whoOf = (s: Staff | undefined): Who | null => (s ? { first: s.name.split(' ')[0], full: s.name } : null);

/** The email plan for a guest: who sends it, who is copied, and the words. */
export interface Plan {
  sender: Staff | undefined;
  senderLabel: string;
  cc: string[];
  ccNames: string[];
  email: Email;
  /** The follow-ups the email takes care of, moved on when it is logged. */
  covers: Task[];
  /** Follow-ups that stay open for their owner, such as Rechaud's call about giving. */
  separate: Task[];
}

export function planFor(g: Guest, settings: Record<string, string>): Plan {
  const open = g.tasks.filter((t) => isOpen(t.f.stage));
  const pool = open.length ? open : g.tasks;
  const isGive = (t: Task) => t.step?.track === 'Give';
  const lead = pool.find((t) => !isGive(t)) ?? pool[0];
  const sender = lead?.owner;
  const giveTask = pool.find(isGive);
  // Giving is mentioned in the email, but its owner follows up on their own unless they are the sender.
  const separate = giveTask && giveTask !== lead && giveTask.owner?.id !== sender?.id ? [giveTask] : [];
  const covers = pool.filter((t) => !separate.includes(t));
  const others: Staff[] = [];
  for (const t of covers) if (t.owner && t.owner.id !== sender?.id && !others.some((o) => o.id === t.owner!.id)) others.push(t.owner);
  const copied = others.slice(0, 1);
  const cc = copied.map((o) => o.email).filter(Boolean);
  const ccNames = copied.map((o) => o.name);
  const steps = g.response?.nextSteps ?? g.tasks.map((t) => t.f.nextStepKey ?? '');
  if (steps.includes('foster') && settings.foster_cc_email) cc.push(settings.foster_cc_email);
  const owners: Partial<Record<Part, Who>> = {};
  for (const t of g.tasks) {
    const part = t.f.nextStepKey ? PART_OF[t.f.nextStepKey] : undefined;
    if (part && ['foster', 'lead', 'serve', 'talk', 'give'].includes(part) && t.owner) owners[part as Part] = whoOf(t.owner)!;
  }
  const email = buildEmail({
    first: g.first,
    steps,
    describes: g.response?.describes ?? [],
    church: g.church ? { name: g.church.name, hasFam: SERVING_STATUSES.includes(g.church.status), myfamUrl: g.church.myfamUrl } : null,
    churchTyped: g.church ? '' : g.churchText,
    catchUp: g.catchUp,
    sender: whoOf(sender),
    owners,
    settings: emailSettings(settings),
  });
  return { sender, senderLabel: lead?.ownerLabel ?? 'Nobody', cc: [...new Set(cc)], ccNames, email, covers, separate };
}

/** A next-step filter: any of these, all of these, or only these. */
export type Match = 'any' | 'all' | 'only';
export function tracksMatch(tracks: Track[], picked: string[], how: Match): boolean {
  if (picked.length === 0) return true;
  if (how === 'all') return picked.every((p) => tracks.includes(p as Track));
  // "Already involved" alongside anything else is ignored, so "pray only" still finds a guest who also ticked it.
  if (how === 'only') {
    const real = tracks.filter((t) => t !== 'Already involved' || picked.includes(t));
    return real.length > 0 && real.every((t) => picked.includes(t));
  }
  return picked.some((p) => tracks.includes(p as Track));
}
