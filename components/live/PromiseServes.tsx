'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ChurchLink, FamilyLink, PersonLink } from '@/components/live/links';
import { Badge, Panel } from '@/components/ui';
import {
  churchHistory,
  eventKind,
  familyHistory,
  messageKind,
  personHistory,
  plainText,
  psDate,
  psIdsForPerson,
  usePsShown,
  type PsChurchHistory,
  type PsFamilyHistory,
  type PsMessage,
  type PsPersonHistory,
} from '@/lib/live/ps';

// "From Promise Serves" panels for person, family and church pages. Each one loads
// only when it is shown, and each has the switch that hides Promise Serves history
// everywhere for this person.

export function PsSwitch({ shown, onChange }: { shown: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" className="text-xs font-semibold text-brand-deep hover:underline" onClick={() => onChange(!shown)}>
      {shown ? 'Hide Promise Serves' : 'Show Promise Serves history'}
    </button>
  );
}

function Shell({ children, empty }: { children: (shown: boolean) => React.ReactNode; empty?: boolean }) {
  const [shown, setShown] = usePsShown();
  if (!shown) {
    return (
      <div className="flex items-center justify-between rounded-md border border-dashed border-line px-4 py-2 text-xs text-ink-soft">
        <span>Promise Serves history is hidden.</span>
        <PsSwitch shown={false} onChange={setShown} />
      </div>
    );
  }
  return (
    <Panel title="From Promise Serves" action={<PsSwitch shown onChange={setShown} />} className={empty ? 'opacity-80' : ''}>
      <div className="space-y-4 px-4 pb-4 text-sm" data-private>
        {children(shown)}
      </div>
    </Panel>
  );
}

function useLoad<T>(load: () => Promise<T>, deps: unknown[]) {
  const [shown] = usePsShown();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!shown) return;
    let live = true;
    setError('');
    load()
      .then((d) => live && setData(d))
      .catch((e: Error) => live && setError(e.message));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown, ...deps]);
  return { data, error };
}

const Small = ({ children }: { children: React.ReactNode }) => <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-soft">{children}</h3>;
const span = (from: string | null, to: string | null) => [psDate(from), psDate(to)].filter(Boolean).join(' to ');

export function Messages({ messages }: { messages: PsMessage[] }) {
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  if (!messages.length) return null;
  const list = all ? messages : messages.slice(0, 5);
  return (
    <div>
      <Small>Messages and notes ({messages.length})</Small>
      <ul className="mt-1 divide-y divide-line">
        {list.map((m) => {
          const text = plainText(m.body);
          const long = text.length > 220;
          return (
            <li key={m.id} className="py-2">
              <div className="text-xs text-ink-soft">
                {psDate(m.at)} · {messageKind(m.kind)}
                {m.by ? ` · ${m.by}` : ''}
              </div>
              <p className="mt-0.5 whitespace-pre-line">{open === m.id || !long ? text : `${text.slice(0, 220)}…`}</p>
              {long && (
                <button type="button" className="text-xs font-semibold text-brand-deep hover:underline" onClick={() => setOpen(open === m.id ? null : m.id)}>
                  {open === m.id ? 'Show less' : 'Read all'}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {messages.length > 5 && (
        <button type="button" className="mt-1 text-xs font-semibold text-brand-deep hover:underline" onClick={() => setAll(!all)}>
          {all ? 'Show the latest 5' : `Show all ${messages.length}`}
        </button>
      )}
    </div>
  );
}

/** Everything Promise Serves held about one or more of its people. */
export function PsPersonHistoryView({ h }: { h: PsPersonHistory }) {
  return (
    <>
      <div className="text-xs text-ink-soft">
        {h.people.map((p) => (
          <div key={p.id}>
            {p.type ? `${p.type} · ` : ''}in Promise Serves since {psDate(p.since) || 'unknown'}
          </div>
        ))}
      </div>
      {h.roles.length > 0 && (
        <div>
          <Small>Roles</Small>
          <ul className="mt-1 space-y-0.5">
            {h.roles.map((r, i) => (
              <li key={i}>
                <Badge tone="gray">{r.label || 'Linked'}</Badge>{' '}
                {r.churchId ? <ChurchLink id={r.churchId}>{r.org}</ChurchLink> : r.familyId ? <FamilyLink id={r.familyId}>{r.org}</FamilyLink> : r.org}
              </li>
            ))}
          </ul>
        </div>
      )}
      {h.teams.length > 0 && (
        <div>
          <Small>Care Communities</Small>
          <ul className="mt-1 space-y-0.5">
            {h.teams.map((t, i) => (
              <li key={i}>
                {t.label} on {t.familyId ? <FamilyLink id={t.familyId}>{t.team ?? t.family}</FamilyLink> : (t.team ?? t.family ?? 'a Care Community')}
                <span className="text-ink-soft"> · {t.stage}{span(t.from, t.to) ? ` · ${span(t.from, t.to)}` : ''}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {h.events.length > 0 && (
        <div>
          <Small>Events</Small>
          <table className="mt-1 w-full text-left">
            <tbody>
              {h.events.map((e, i) => (
                <tr key={i} className="border-t border-line">
                  <td className="py-1">{eventKind(e.kind)}</td>
                  <td className="py-1 text-ink-soft">{e.label}</td>
                  <td className="py-1 text-right font-semibold">{e.count}</td>
                  <td className="py-1 pl-3 text-right text-xs text-ink-soft">{e.first === e.last ? psDate(e.last) : `${psDate(e.first)} to ${psDate(e.last)}`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Messages messages={h.messages} />
      {!h.roles.length && !h.teams.length && !h.events.length && !h.messages.length && <p className="text-ink-soft">No roles, Care Communities, events or messages.</p>}
    </>
  );
}

export function PsPersonPanel({ personId }: { personId: string }) {
  const { data, error } = useLoad(async () => {
    const ids = await psIdsForPerson(personId);
    return ids.length ? personHistory(ids) : null;
  }, [personId]);
  if (!error && data === null) return null; // nothing in Promise Serves for this person (or still loading)
  return <Shell>{() => (error ? <p className="text-ink-soft">Could not load: {error}</p> : data && <PsPersonHistoryView h={data} />)}</Shell>;
}

export function PsFamilyPanel({ familyId }: { familyId: string }) {
  const { data, error } = useLoad<PsFamilyHistory>(() => familyHistory(familyId), [familyId]);
  if (!error && (!data || !data.families.length)) return null;
  return (
    <Shell>
      {() =>
        error ? (
          <p className="text-ink-soft">Could not load: {error}</p>
        ) : (
          data && (
            <>
              {data.families.map((f) => (
                <div key={f.id} className="text-xs text-ink-soft">
                  {f.name}: <span className="font-semibold text-ink">{f.status ?? 'No status'}</span>
                  {f.church ? ` · ${f.church}` : ''} · since {psDate(f.since)}
                  {f.closed ? ` · closed ${psDate(f.closed)}` : ''}
                </div>
              ))}
              {data.children?.length > 0 && (
                <div>
                  <Small>Children in Promise Serves ({data.children.length})</Small>
                  <ul className="mt-1 space-y-0.5">
                    {data.children.map((c, i) => (
                      <li key={i}>
                        {c.name || 'No name'} <span className="text-ink-soft">· {c.type?.replace(/ Child$/, '') ?? 'Unknown'}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {data.teams.length > 0 && (
                <div>
                  <Small>Care Communities</Small>
                  <ul className="mt-1 space-y-0.5">
                    {data.teams.map((t) => (
                      <li key={t.id}>
                        {t.team ?? 'Care Community'} <span className="text-ink-soft">· {t.stage} · {t.members} people · {t.events} events{span(t.from, t.to) ? ` · ${span(t.from, t.to)}` : ''}</span>
                        {t.update && <p className="text-xs text-ink-soft">{t.update}</p>}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {data.notes.length > 0 && (
                <div>
                  <Small>Timeline notes</Small>
                  <ul className="mt-1 space-y-1">
                    {data.notes.map((n, i) => (
                      <li key={i}>
                        <span className="text-xs text-ink-soft">{psDate(n.at)}</span> {n.note}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <Messages messages={data.messages} />
            </>
          )
        )
      }
    </Shell>
  );
}

export function PsChurchPanel({ churchId }: { churchId: string }) {
  const { data, error } = useLoad<PsChurchHistory>(() => churchHistory(churchId), [churchId]);
  const [all, setAll] = useState(false);
  if (!error && (!data || !data.linked)) return null;
  return (
    <Shell>
      {() =>
        error ? (
          <p className="text-ink-soft">Could not load: {error}</p>
        ) : (
          data && (
            <>
              <div>
                <Small>People ({data.people.length})</Small>
                <ul className="mt-1 space-y-0.5">
                  {(all ? data.people : data.people.slice(0, 12)).map((p) => (
                    <li key={p.psId}>
                      {p.personId ? <PersonLink id={p.personId}>{p.name}</PersonLink> : <Link href={`/live/promise-serves?p=${encodeURIComponent(p.psId)}`} className="underline decoration-line underline-offset-2">{p.name}</Link>}
                      <span className="text-ink-soft"> · {p.labels.filter(Boolean).join(', ')}</span>
                    </li>
                  ))}
                </ul>
                {data.people.length > 12 && (
                  <button type="button" className="mt-1 text-xs font-semibold text-brand-deep hover:underline" onClick={() => setAll(!all)}>
                    {all ? 'Show fewer' : `Show all ${data.people.length}`}
                  </button>
                )}
              </div>
              {data.teams.length > 0 && (
                <div>
                  <Small>Care Communities ({data.teams.length})</Small>
                  <ul className="mt-1 space-y-0.5">
                    {data.teams.map((t, i) => (
                      <li key={i}>
                        {t.familyId ? <FamilyLink id={t.familyId}>{t.team ?? 'Care Community'}</FamilyLink> : (t.team ?? 'Care Community')}
                        <span className="text-ink-soft"> · {t.stage}{span(t.from, t.to) ? ` · ${span(t.from, t.to)}` : ''}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <Messages messages={data.messages} />
            </>
          )
        )
      }
    </Shell>
  );
}
