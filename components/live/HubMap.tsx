'use client';

import { useEffect, useRef, useState } from 'react';
import type { GeoJSONSource, Map as MapboxMap, MapMouseEvent } from 'mapbox-gl';
import type { Feature, FeatureCollection, MultiPolygon, Polygon } from 'geojson';
import 'mapbox-gl/dist/mapbox-gl.css';
import { HOME, MAPBOX_TOKEN, type LngLat } from '@/lib/live/geo';

export interface MapPoint {
  id: string;
  kind: string;
  name: string;
  color: string;
  lat: number;
  lng: number;
}
export interface ZipBubble {
  zip: string;
  count: number;
  lat: number;
  lng: number;
}

const fc = (features: Feature[]): FeatureCollection => ({ type: 'FeatureCollection', features });

/**
 * The C127 map: everyone placed by address, an optional drive-time area, and
 * optional zip code bubbles. Clicking a dot, a zip bubble or the map itself is
 * passed up, so the page decides what it means.
 */
export function HubMap({ points, area, zips, center, onPoint, onZip, onMap, picking }: {
  points: MapPoint[];
  area: Feature<Polygon | MultiPolygon> | null;
  zips: ZipBubble[];
  center: LngLat | null;
  onPoint: (p: { id: string; kind: string }) => void;
  onZip: (zip: string) => void;
  onMap: (at: LngLat) => void;
  picking: boolean;
}) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<MapboxMap | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const handlers = useRef({ onPoint, onZip, onMap });
  handlers.current = { onPoint, onZip, onMap };

  useEffect(() => {
    if (!MAPBOX_TOKEN) return;
    let cancelled = false;
    (async () => {
      const mapboxgl = (await import('mapbox-gl')).default;
      if (cancelled || !el.current) return;
      mapboxgl.accessToken = MAPBOX_TOKEN;
      const m = new mapboxgl.Map({ container: el.current, style: 'mapbox://styles/mapbox/light-v11', center: HOME, zoom: 8.6 });
      map.current = m;
      m.addControl(new mapboxgl.NavigationControl({ showCompass: false }), 'top-right');
      m.on('error', (e) => {
        if (/token|unauthorized|forbidden/i.test(String(e.error?.message))) setFailed(true);
      });
      m.on('load', () => {
        m.addSource('area', { type: 'geojson', data: fc([]) });
        m.addLayer({ id: 'area-fill', type: 'fill', source: 'area', paint: { 'fill-color': '#00A499', 'fill-opacity': 0.12 } });
        m.addLayer({ id: 'area-line', type: 'line', source: 'area', paint: { 'line-color': '#00857C', 'line-width': 2 } });
        m.addSource('zips', { type: 'geojson', data: fc([]) });
        m.addLayer({ id: 'zips', type: 'circle', source: 'zips', paint: { 'circle-color': '#262626', 'circle-opacity': 0.12, 'circle-stroke-color': '#262626', 'circle-stroke-width': 1, 'circle-radius': ['interpolate', ['linear'], ['get', 'count'], 1, 10, 50, 30] } });
        m.addLayer({ id: 'zip-labels', type: 'symbol', source: 'zips', layout: { 'text-field': ['concat', ['get', 'zip'], '\n', ['to-string', ['get', 'count']]], 'text-size': 10 }, paint: { 'text-color': '#262626' } });
        m.addSource('points', { type: 'geojson', data: fc([]) });
        m.addLayer({ id: 'points', type: 'circle', source: 'points', paint: { 'circle-color': ['get', 'color'], 'circle-radius': 5, 'circle-stroke-color': '#fff', 'circle-stroke-width': 1.2 } });
        m.addSource('center', { type: 'geojson', data: fc([]) });
        m.addLayer({ id: 'center', type: 'circle', source: 'center', paint: { 'circle-color': '#262626', 'circle-radius': 7, 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 } });

        const popup = new mapboxgl.Popup({ closeButton: false, closeOnClick: false, offset: 8 });
        m.on('mouseenter', 'points', (e) => {
          m.getCanvas().style.cursor = 'pointer';
          const f = e.features?.[0];
          if (f) popup.setLngLat((f.geometry as GeoJSON.Point).coordinates as LngLat).setText(`${f.properties?.name} · ${f.properties?.kind}`).addTo(m);
        });
        m.on('mouseleave', 'points', () => {
          m.getCanvas().style.cursor = '';
          popup.remove();
        });
        m.on('mouseenter', 'zips', () => (m.getCanvas().style.cursor = 'pointer'));
        m.on('mouseleave', 'zips', () => (m.getCanvas().style.cursor = ''));
        m.on('click', (e: MapMouseEvent) => {
          const hit = m.queryRenderedFeatures(e.point, { layers: ['points', 'zips'].filter((l) => m.getLayer(l)) });
          const pt = hit.find((f) => f.layer?.id === 'points');
          if (pt) return handlers.current.onPoint({ id: String(pt.properties?.id), kind: String(pt.properties?.kind) });
          const zip = hit.find((f) => f.layer?.id === 'zips');
          if (zip) return handlers.current.onZip(String(zip.properties?.zip));
          handlers.current.onMap([e.lngLat.lng, e.lngLat.lat]);
        });
        setReady(true);
      });
    })().catch(() => setFailed(true));
    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
    };
  }, []);

  useEffect(() => {
    const m = map.current;
    if (!ready || !m) return;
    (m.getSource('points') as GeoJSONSource).setData(fc(points.map((p) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [p.lng, p.lat] }, properties: { id: p.id, kind: p.kind, name: p.name, color: p.color } }))));
  }, [ready, points]);

  useEffect(() => {
    const m = map.current;
    if (!ready || !m) return;
    (m.getSource('zips') as GeoJSONSource).setData(fc(zips.map((z) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [z.lng, z.lat] }, properties: { zip: z.zip, count: z.count } }))));
  }, [ready, zips]);

  useEffect(() => {
    const m = map.current;
    if (!ready || !m) return;
    (m.getSource('area') as GeoJSONSource).setData(fc(area ? [area] : []));
    (m.getSource('center') as GeoJSONSource).setData(fc(center ? [{ type: 'Feature', geometry: { type: 'Point', coordinates: center }, properties: {} }] : []));
    if (area) {
      const all = (area.geometry.type === 'Polygon' ? [area.geometry.coordinates] : area.geometry.coordinates).flatMap((p) => p[0]);
      const xs = all.map((c) => c[0]);
      const ys = all.map((c) => c[1]);
      m.fitBounds([[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]], { padding: 40, duration: 600 });
    } else if (center) {
      m.easeTo({ center, zoom: Math.max(m.getZoom(), 10) });
    }
  }, [ready, area, center]);

  useEffect(() => {
    if (map.current && ready) map.current.getCanvas().style.cursor = picking ? 'crosshair' : '';
  }, [picking, ready]);

  if (!MAPBOX_TOKEN || failed) {
    return (
      <div className="flex h-full min-h-[24rem] items-center justify-center rounded-md border border-dashed border-line bg-paper p-6 text-center text-sm text-ink-soft">
        The street map needs a working Mapbox token on the site. The lists beside it still work.
      </div>
    );
  }
  return <div ref={el} className="h-full min-h-[24rem] w-full overflow-hidden rounded-md" data-private />;
}
