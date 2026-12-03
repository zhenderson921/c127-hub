// Map helpers for the Live tool: looking up addresses, drive times and distances.
// Everything goes through Mapbox with the site's public token, from the browser of
// the staff member using the map. Nothing here stores anything by itself.

import type { Feature, MultiPolygon, Polygon } from 'geojson';

export const MAPBOX_TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN || '';
/** Central Florida, so an address lookup prefers the nearby match. */
export const HOME: [number, number] = [-81.38, 28.54];

export type LngLat = [number, number];

export function addressOf(r: { street: string; city: string; state: string; zip: string }): string {
  if (!r.street.trim() && !r.zip.trim()) return '';
  return [r.street, r.city, [r.state || 'FL', r.zip].filter(Boolean).join(' ')].filter((x) => x && x.trim()).join(', ');
}

/** The point for an address, or null when Mapbox has no confident match. */
export async function geocode(address: string): Promise<LngLat | null> {
  if (!MAPBOX_TOKEN || !address) return null;
  const url = `https://api.mapbox.com/search/geocode/v6/forward?q=${encodeURIComponent(address)}&country=us&limit=1&proximity=${HOME.join(',')}&access_token=${MAPBOX_TOKEN}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Address lookup failed (${res.status})`);
  const json = await res.json();
  const f = json.features?.[0];
  if (!f) return null;
  // A street address should come back as an address or street, not just a town.
  const kind = f.properties?.feature_type;
  if (!['address', 'street', 'secondary_address', 'postcode'].includes(kind)) return null;
  return f.geometry.coordinates as LngLat;
}

/** The area someone can drive to from a point within the given minutes. */
export async function driveArea(from: LngLat, minutes: number): Promise<Feature<Polygon | MultiPolygon> | null> {
  if (!MAPBOX_TOKEN) return null;
  const url = `https://api.mapbox.com/isochrone/v1/mapbox/driving/${from[0]},${from[1]}?contours_minutes=${minutes}&polygons=true&access_token=${MAPBOX_TOKEN}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Drive time lookup failed (${res.status})`);
  const json = await res.json();
  return json.features?.[0] ?? null;
}

/** Driving minutes from one point to each of up to 24 others (null where there is no route). */
export async function driveMinutes(from: LngLat, to: LngLat[]): Promise<(number | null)[]> {
  if (!MAPBOX_TOKEN || !to.length) return to.map(() => null);
  const coords = [from, ...to.slice(0, 24)].map((c) => `${c[0].toFixed(5)},${c[1].toFixed(5)}`).join(';');
  const url = `https://api.mapbox.com/directions-matrix/v1/mapbox/driving/${coords}?sources=0&annotations=duration&access_token=${MAPBOX_TOKEN}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Drive time lookup failed (${res.status})`);
  const json = await res.json();
  const row: (number | null)[] = json.durations?.[0] ?? [];
  return to.slice(0, 24).map((_, i) => (row[i + 1] == null ? null : Math.round((row[i + 1] as number) / 60)));
}

/** Straight-line miles between two points. */
export function miles(a: LngLat, b: LngLat): number {
  const rad = Math.PI / 180;
  const dLat = (b[1] - a[1]) * rad;
  const dLng = (b[0] - a[0]) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(dLng / 2) ** 2;
  return 3958.8 * 2 * Math.asin(Math.sqrt(h));
}

function inRing(p: LngLat, ring: number[][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function inArea(p: LngLat, area: Feature<Polygon | MultiPolygon>): boolean {
  const polys = area.geometry.type === 'Polygon' ? [area.geometry.coordinates] : area.geometry.coordinates;
  return polys.some((rings) => inRing(p, rings[0]) && !rings.slice(1).some((hole) => inRing(p, hole)));
}

/** Nearest first, by drive time where Mapbox gives one, else by straight line. */
export async function nearestByDrive<T>(from: LngLat, items: T[], at: (t: T) => LngLat | null, count = 8): Promise<{ item: T; minutes: number | null; miles: number }[]> {
  const placed = items
    .map((item) => ({ item, p: at(item) }))
    .filter((x): x is { item: T; p: LngLat } => !!x.p)
    .map((x) => ({ ...x, miles: miles(from, x.p) }))
    .sort((a, b) => a.miles - b.miles)
    .slice(0, 24);
  let minutes: (number | null)[] = placed.map(() => null);
  try {
    minutes = await driveMinutes(from, placed.map((x) => x.p));
  } catch {
    // Straight-line distance still orders them.
  }
  return placed
    .map((x, i) => ({ item: x.item, minutes: minutes[i], miles: Math.round(x.miles * 10) / 10 }))
    .sort((a, b) => (a.minutes ?? a.miles * 2) - (b.minutes ?? b.miles * 2))
    .slice(0, count);
}
