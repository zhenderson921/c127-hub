'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import type { Feature, MultiPolygon, Polygon } from 'geojson';
import { HubMap, type MapPoint, type ZipBubble } from '@/components/live/HubMap';
import { PageHeader } from '@/components/live/Header';
import { IconLayers } from '@/components/live/icons';
import { Sheet } from '@/components/live/Sheet';
import { Panel } from '@/components/ui';
import { addressOf, driveArea, geocode, geocodeMany, inArea, inParallel, miles, MAPBOX_TOKEN, type LngLat } from '@/lib/live/geo';
import { useIsMobile } from '@/lib/live/mobile';
import { useSticky } from '@/lib/live/sticky';
import { useLive } from '@/lib/live/store';
import { personName } from '@/lib/live/types';

const KINDS = [
  { key: 'FAM church', color: '#00A499', help: 'Engaged or Equipped' },
  { key: 'Other church', color: '#8A8F8E', help: 'Not Closed' },
  { key: 'Family', color: '#C2620A', help: 'Not Closed' },
  { key: 'Advocate', color: '#6B4FBB', help: 'Advocates and point people' },
  { key: 'Volunteer', color: '#2B6CB0', help: 'People tagged Volunteer' },
  { key: 'Guest', color: '#D53F8C', help: 'Experience guests' },
] as const;
type Kind = (typeof KINDS)[number]['key'];
const colorOf = Object.fromEntries(KINDS.map((k) => [k.key, k.color])) as Record<Kind, string>;

interface Entry {
  id: string;
  kind: Kind;
  name: string;
  href: string;
  lat: number | null;
  lng: number | null;
  zip: string;
  address: string;
  table: 'churches' | 'families' | 'people';
}

export default function MapPage() {
  return (
    <Suspense>
      <MapView />
    </Suspense>
  );
}

function MapView() {
  const { churches, families, people, roles, responses, visits, updateChurch, updateFamily, updatePerson } = useLive();
  const params = useSearchParams();
  const [shown, setShown] = useSticky<Kind[]>('map.kinds', ['FAM church', 'Family', 'Advocate']);
  const [zipText, setZipText] = useSticky('map.zips', '');
  const [showZips, setShowZips] = useSticky('map.showZips', false);
  const [minutes, setMinutes] = useSticky('map.minutes', 20);
  const [center, setCenter] = useState<LngLat | null>(null);
  const [centerLabel, setCenterLabel] = useState('');
  const [area, setArea] = useState<Feature<Polygon | MultiPolygon> | null>(null);
  const [picking, setPicking] = useState(false);
  // On a phone the layers and drive-time choices are a sheet, so the map gets the screen.
  const mobile = useIsMobile();
  const [options, setOptions] = useState(false);
  const [search, setSearch] = useState('');
  const [zip, setZip] = useState<string | null>(null);
  const [busy, setBusy] = useState('');
  const [note, setNote] = useState('');

  const entries = useMemo<Entry[]>(() => {
    const out: Entry[] = [];
    for (const c of churches) {
      if (c.status === 'Closed') continue;
      const fam = c.status === 'Engaged' || c.status === 'Equipped';
      out.push({ id: c.id, kind: fam ? 'FAM church' : 'Other church', name: c.campus ? `${c.name} (${c.campus})` : c.name, href: `/live/churches/${c.id}`, lat: c.lat, lng: c.lng, zip: c.zip, address: addressOf(c), table: 'churches' });
    }
    for (const f of families) {
      if (f.familyStatus === 'Closed') continue;
      out.push({ id: f.id, kind: 'Family', name: f.name, href: `/live/families/${f.id}`, lat: f.lat, lng: f.lng, zip: f.zip, address: addressOf(f), table: 'families' });
    }
    const advocates = new Set(roles.filter((r) => r.role === 'Advocate' || r.role === 'Point Person').map((r) => r.personId));
    const volunteers = new Set(roles.filter((r) => r.role === 'Volunteer').map((r) => r.personId));
    const guests = new Set([...responses.map((r) => r.personId), ...visits.map((v) => v.personId)].filter(Boolean) as string[]);
    for (const p of people) {
      const kind: Kind | null = advocates.has(p.id) ? 'Advocate' : volunteers.has(p.id) ? 'Volunteer' : guests.has(p.id) ? 'Guest' : null;
      if (!kind) continue;
      out.push({ id: p.id, kind, name: personName(p), href: `/live/people/${p.id}`, lat: p.lat, lng: p.lng, zip: p.zip, address: addressOf(p), table: 'people' });
    }
    return out;
  }, [churches, families, people, roles, responses, visits]);

  const zipList = zipText.split(/[\s,;]+/).map((z) => z.trim()).filter(Boolean);
  const inZips = (e: Entry) => !zipList.length || zipList.some((z) => e.zip.startsWith(z));
  const visible = entries.filter((e) => shown.includes(e.kind) && inZips(e));
  const placed = visible.filter((e) => e.lat !== null && e.lng !== null);
  const points: MapPoint[] = useMemo(() => placed.map((e) => ({ id: e.id, kind: e.kind, name: e.name, color: colorOf[e.kind], lat: e.lat!, lng: e.lng! })), [placed]);

  const zips: ZipBubble[] = useMemo(() => {
    if (!showZips) return [];
    const by = new Map<string, Entry[]>();
    for (const e of placed) if (e.zip) by.set(e.zip.slice(0, 5), [...(by.get(e.zip.slice(0, 5)) ?? []), e]);
    return [...by].map(([z, list]) => ({ zip: z, count: list.length, lat: list.reduce((s, e) => s + e.lat!, 0) / list.length, lng: list.reduce((s, e) => s + e.lng!, 0) / list.length }));
  }, [placed, showZips]);

  const toPlace = entries.filter((e) => (e.lat === null || e.lng === null) && e.address);
  const noAddress = entries.filter((e) => (e.lat === null || e.lng === null) && !e.address).length;

  // Drive-time area around the chosen center.
  useEffect(() => {
    if (!center || !minutes) {
      setArea(null);
      return;
    }
    let live = true;
    setBusy('Working out drive times…');
    driveArea(center, minutes)
      .then((a) => live && setArea(a))
      .catch((err) => live && setNote(err.message))
      .finally(() => live && setBusy(''));
    return () => {
      live = false;
    };
  }, [center, minutes]);

  // Opened from a family's page: center on that family.
  useEffect(() => {
    const fam = params.get('family');
    const f = fam ? families.find((x) => x.id === fam) : undefined;
    if (f && f.lat !== null && f.lng !== null) {
      setCenter([f.lng, f.lat]);
      setCenterLabel(f.name);
      if (!shown.includes('FAM church') || !shown.includes('Advocate')) setShown([...new Set([...shown, 'FAM church', 'Advocate', 'Volunteer'] as Kind[])]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params, families]);

  // Addresses Mapbox could not find, so the map does not ask about them every time.
  const MISSED = 'c127.map.missed';
  const missedSet = (): Set<string> => {
    try {
      return new Set(JSON.parse(localStorage.getItem(MISSED) || '[]'));
    } catch {
      return new Set();
    }
  };

  async function placeAddresses(auto = false) {
    const skip = auto ? missedSet() : new Set<string>();
    const list = toPlace.filter((e) => !skip.has(e.address));
    if (!list.length) return;
    setNote('');
    setBusy(`Looking up ${list.length} addresses…`);
    let points: (LngLat | null)[];
    try {
      points = await geocodeMany(list.map((e) => e.address), (n) => setBusy(`Looking up addresses: ${n} of ${list.length}`));
    } catch (err) {
      setBusy('');
      setNote(err instanceof Error ? err.message : 'The address lookup stopped.');
      return;
    }
    let done = 0;
    const missed: string[] = [];
    const found = list.map((e, i) => ({ e, at: points[i] })).filter((x) => {
      if (!x.at) missed.push(x.e.address);
      return !!x.at;
    });
    setBusy(`Saving ${found.length} places…`);
    await inParallel(found, async ({ e, at }) => {
      const patch = { lng: at![0], lat: at![1] };
      const ok = e.table === 'churches' ? await updateChurch(e.id, patch) : e.table === 'families' ? await updateFamily(e.id, patch) : await updatePerson(e.id, patch);
      if (ok) done++;
      else missed.push(e.address);
      if (done % 25 === 0) setBusy(`Saving places: ${done} of ${found.length}`);
    });
    try {
      localStorage.setItem(MISSED, JSON.stringify([...new Set([...missedSet(), ...missed])]));
    } catch {
      // Only means the map may ask about those addresses again.
    }
    setBusy('');
    setNote(`Placed ${done} on the map.${missed.length ? ` ${missed.length} addresses could not be found; check them on their records.` : ''}`);
  }

  // New or changed addresses are placed by themselves when the map opens.
  const autoRan = useRef(false);
  useEffect(() => {
    if (autoRan.current || !MAPBOX_TOKEN || !toPlace.length) return;
    autoRan.current = true;
    void placeAddresses(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toPlace.length]);

  async function findCenter(e: React.FormEvent) {
    e.preventDefault();
    const q = search.trim();
    if (!q) return;
    const hit = entries.find((x) => x.name.toLowerCase() === q.toLowerCase() && x.lat !== null);
    if (hit) {
      setCenter([hit.lng!, hit.lat!]);
      setCenterLabel(hit.name);
      setOptions(false);
      return;
    }
    setBusy('Finding that address…');
    try {
      const at = await geocode(/fl|florida|\d{5}/i.test(q) ? q : `${q}, FL`);
      if (at) {
        setCenter(at);
        setCenterLabel(q);
        setOptions(false);
      } else setNote('No address found for that. Try a street and city, or a zip code.');
    } catch (err) {
      setNote(err instanceof Error ? err.message : 'The address lookup failed.');
    }
    setBusy('');
  }

  const inside = area && center ? placed.filter((e) => inArea([e.lng!, e.lat!], area)).map((e) => ({ e, mi: miles(center, [e.lng!, e.lat!]) })).sort((a, b) => a.mi - b.mi) : null;
  const inZip = zip ? visible.filter((e) => e.zip.startsWith(zip)).map((e) => ({ e, mi: center && e.lat !== null ? miles(center, [e.lng!, e.lat!]) : null })) : null;
  const list = inZip ?? inside;

  const controls = (
          <div className="space-y-4 text-sm lg:p-4">
            <fieldset className="space-y-1.5">
              <legend className="label">Layers</legend>
              {KINDS.map((k) => {
                const all = entries.filter((e) => e.kind === k.key);
                const on = all.filter((e) => e.lat !== null).length;
                return (
                  <label key={k.key} className="flex items-center gap-2" title={k.help}>
                    <input type="checkbox" checked={shown.includes(k.key)} onChange={(ev) => setShown(ev.target.checked ? [...shown, k.key] : shown.filter((x) => x !== k.key))} />
                    <span className="h-3 w-3 rounded-full" style={{ background: k.color }} aria-hidden />
                    <span className="flex-1">{k.key}</span>
                    <span className="num text-xs text-ink-soft">{on}{on < all.length ? ` of ${all.length}` : ''}</span>
                  </label>
                );
              })}
            </fieldset>
            <div>
              <label htmlFor="map-zips" className="label">Zip codes</label>
              <input id="map-zips" className="field" placeholder="e.g. 32803, 32789" value={zipText} onChange={(e) => setZipText(e.target.value)} />
            </div>
            <label className="flex items-center gap-2"><input type="checkbox" checked={showZips} onChange={(e) => setShowZips(e.target.checked)} />Show zip code bubbles</label>
            <form onSubmit={findCenter} className="space-y-2 border-t border-line pt-4">
              <div className="label">Drive time from</div>
              <input aria-label="Address, zip or a name on the map" className="field" placeholder="Address, zip, or a name" value={search} onChange={(e) => setSearch(e.target.value)} list="map-names" />
              <datalist id="map-names">{entries.filter((e) => e.lat !== null).slice(0, 2000).map((e) => <option key={`${e.kind}${e.id}`} value={e.name} />)}</datalist>
              <div className="flex gap-2">
                <button type="submit" className="btn-ghost flex-1">Go</button>
                <button type="button" className={`btn-ghost flex-1 ${picking ? 'border-brand text-brand-dark' : ''}`} onClick={() => { setPicking(!picking); setOptions(false); }}>{picking ? (mobile ? 'Tap the map…' : 'Click the map…') : 'Pick on map'}</button>
              </div>
              <div>
                <label htmlFor="map-min" className="label">Within</label>
                <select id="map-min" className="field" value={minutes} onChange={(e) => setMinutes(Number(e.target.value))}>
                  {[10, 15, 20, 30, 45, 60].map((m) => <option key={m} value={m}>{m} minutes&rsquo; drive</option>)}
                </select>
              </div>
              {center && (
                <p className="text-xs text-ink-soft" data-private>
                  From <strong>{centerLabel || 'the point you picked'}</strong>. <button type="button" className="font-semibold text-brand-dark underline" onClick={() => { setCenter(null); setCenterLabel(''); }}>Clear</button>
                </p>
              )}
            </form>
            <div className="border-t border-line pt-4 text-xs text-ink-soft">
              {toPlace.length > 0 ? (
                <>
                  <p>{toPlace.length} records have an address that is not on the map yet{noAddress ? `, and ${noAddress} have no address` : ''}.</p>
                  <button className="btn-ghost mt-2 w-full" disabled={!!busy || !MAPBOX_TOKEN} onClick={() => placeAddresses()}>Place {toPlace.length} on the map</button>
                </>
              ) : (
                <p>Every record with an address is on the map{noAddress ? `. ${noAddress} have no address` : ''}.</p>
              )}
            </div>
            {(busy || note) && <p className="text-xs font-semibold text-ink" role="status">{busy || note}</p>}
          </div>
  );

  return (
    <>
      <PageHeader title="Map" sub="Churches, families, advocates, volunteers and guests by address. Pick a starting point to see who is within a drive time, or show zip codes and click one to list everyone there." />
      <div className="grid gap-4 xl:grid-cols-[18rem_minmax(0,1fr)_20rem]">
        {mobile ? (
          <>
            <div className="flex items-center gap-2">
              <button className="btn-ghost flex-1 rounded-xl" onClick={() => setOptions(true)}><IconLayers className="h-5 w-5" />Layers and drive time</button>
              {picking && <span className="text-sm font-semibold text-brand-dark" role="status">Tap the map…</span>}
            </div>
            {(busy || note) && <p className="text-xs font-semibold text-ink" role="status">{busy || note}</p>}
            <Sheet open={options} onClose={() => setOptions(false)} title="Map options" footer={<button className="btn-primary w-full" onClick={() => setOptions(false)}>Show the map</button>}>{controls}</Sheet>
          </>
        ) : (
          <Panel title="Show">{controls}</Panel>
        )}

        <div className="h-[56dvh] min-h-[24rem] lg:h-[34rem] xl:h-[calc(100vh-12rem)]">
          <HubMap
            points={points}
            area={area}
            zips={zips}
            center={center}
            picking={picking}
            onPoint={({ id }) => {
              const e = entries.find((x) => x.id === id);
              if (e && e.lat !== null) {
                setCenter([e.lng!, e.lat!]);
                setCenterLabel(e.name);
                setZip(null);
              }
            }}
            onZip={(z) => setZip(z)}
            onMap={(at) => {
              if (!picking) return;
              setPicking(false);
              setCenter(at);
              setCenterLabel('');
              setZip(null);
            }}
          />
        </div>

        <Panel
          title={zip ? `Zip ${zip}` : inside ? `Within ${minutes} minutes` : 'Who is here'}
          action={zip ? <button className="text-xs font-semibold text-brand-dark underline" onClick={() => setZip(null)}>Close</button> : undefined}
        >
          {list ? (
            list.length ? (
              <ul className="divide-y divide-line lg:max-h-[calc(100vh-14rem)] lg:overflow-y-auto" data-private>
                {KINDS.filter((k) => list.some((x) => x.e.kind === k.key)).map((k) => (
                  <li key={k.key} className="px-4 py-2">
                    <div className="mb-1 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-ink-soft"><span className="h-2.5 w-2.5 rounded-full" style={{ background: k.color }} />{k.key} · {list.filter((x) => x.e.kind === k.key).length}</div>
                    <ul className="space-y-0.5">
                      {list.filter((x) => x.e.kind === k.key).map(({ e, mi }) => (
                        <li key={e.id} className="flex justify-between gap-2 py-1.5 text-sm lg:py-0">
                          <Link href={e.href} className="truncate font-semibold text-brand-deep underline decoration-brand/30 underline-offset-2">{e.name}</Link>
                          {mi !== null && <span className="num shrink-0 text-xs text-ink-soft">{mi.toFixed(1)} mi</span>}
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="p-4 text-sm text-ink-soft">Nobody on the layers you have switched on.</p>
            )
          ) : (
            <div className="space-y-2 p-4 text-sm text-ink-soft">
              <p>{placed.length} on the map with these layers{zipList.length ? ' and zip codes' : ''}.</p>
              <p>{mobile ? 'Tap a dot, or open “Layers and drive time” to type an address or pick a spot and list everyone within a drive time. Turn on zip code bubbles and tap one to list everyone in that zip.' : 'Click a dot, type an address, or pick a spot to list everyone within a drive time. Turn on zip code bubbles and click one to list everyone in that zip.'}</p>
            </div>
          )}
        </Panel>
      </div>
    </>
  );
}
