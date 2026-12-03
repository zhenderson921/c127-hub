'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ChurchLink, PersonLink } from '@/components/live/links';
import { Panel } from '@/components/ui';
import { addressOf, geocode, nearestByDrive, type LngLat } from '@/lib/live/geo';
import { useLive } from '@/lib/live/store';
import { personName, type Family } from '@/lib/live/types';

type Near = { id: string; name: string; minutes: number | null; miles: number };

/** The FAM churches, advocates and volunteers closest to a family by drive time. */
export function NearFamily({ family }: { family: Family }) {
  const { churches, people, roles, updateFamily } = useLive();
  const [near, setNear] = useState<{ churches: Near[]; advocates: Near[]; volunteers: Near[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const at: LngLat | null = family.lat !== null && family.lng !== null ? [family.lng, family.lat] : null;

  useEffect(() => {
    if (!at) return;
    let live = true;
    setBusy(true);
    const famChurches = churches.filter((c) => c.status === 'Engaged' || c.status === 'Equipped');
    const ids = (role: string[]) => new Set(roles.filter((r) => role.includes(r.role)).map((r) => r.personId));
    const adv = ids(['Advocate', 'Point Person']);
    const vol = ids(['Volunteer']);
    const pt = (x: { lat: number | null; lng: number | null }): LngLat | null => (x.lat !== null && x.lng !== null ? [x.lng, x.lat] : null);
    Promise.all([
      nearestByDrive(at, famChurches, pt, 5),
      nearestByDrive(at, people.filter((p) => adv.has(p.id)), pt, 5),
      nearestByDrive(at, people.filter((p) => vol.has(p.id) && !adv.has(p.id)), pt, 5),
    ])
      .then(([c, a, v]) => {
        if (!live) return;
        setNear({
          churches: c.map((x) => ({ id: x.item.id, name: x.item.campus ? `${x.item.name} (${x.item.campus})` : x.item.name, minutes: x.minutes, miles: x.miles })),
          advocates: a.map((x) => ({ id: x.item.id, name: personName(x.item), minutes: x.minutes, miles: x.miles })),
          volunteers: v.map((x) => ({ id: x.item.id, name: personName(x.item), minutes: x.minutes, miles: x.miles })),
        });
      })
      .finally(() => live && setBusy(false));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [family.lat, family.lng, churches, people, roles]);

  async function place() {
    setNote('');
    const a = addressOf(family);
    if (!a) return setNote('Add a street address first.');
    try {
      const p = await geocode(a);
      if (!p) return setNote('That address could not be found. Check it and try again.');
      await updateFamily(family.id, { lng: p[0], lat: p[1] });
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'The lookup failed.');
    }
  }

  const when = (n: Near) => (n.minutes !== null ? `${n.minutes} min` : `${n.miles} mi`);
  const group = (title: string, list: Near[], link: (n: Near) => React.ReactNode, empty: string) => (
    <div>
      <div className="label">{title}</div>
      {list.length ? (
        <ul className="space-y-0.5">{list.map((n) => <li key={n.id} className="flex justify-between gap-2 text-sm">{link(n)}<span className="num shrink-0 text-xs text-ink-soft">{when(n)}</span></li>)}</ul>
      ) : (
        <p className="text-sm text-ink-soft">{empty}</p>
      )}
    </div>
  );

  return (
    <Panel title="Who is near" action={at ? <Link href={`/live/map?family=${family.id}`} className="text-xs font-semibold text-brand-dark underline">Open the map</Link> : undefined}>
      <div className="space-y-3 p-4" data-private>
        {!at ? (
          <>
            <p className="text-sm text-ink-soft">This family is not on the map yet.</p>
            <button className="btn-ghost" onClick={place}>Place them by their address</button>
            {note && <p className="text-xs font-semibold">{note}</p>}
          </>
        ) : busy && !near ? (
          <p className="text-sm text-ink-soft">Working out drive times…</p>
        ) : near ? (
          <>
            {group('FAM churches', near.churches, (n) => <ChurchLink id={n.id}>{n.name}</ChurchLink>, 'No FAM church is on the map yet.')}
            {group('Advocates', near.advocates, (n) => <PersonLink id={n.id}>{n.name}</PersonLink>, 'No advocate is on the map yet.')}
            {group('Volunteers', near.volunteers, (n) => <PersonLink id={n.id}>{n.name}</PersonLink>, 'No volunteer is on the map yet.')}
            <p className="text-xs text-ink-soft">Drive times from Mapbox; straight-line miles where no time came back. Only records placed on the map are counted.</p>
          </>
        ) : null}
      </div>
    </Panel>
  );
}
