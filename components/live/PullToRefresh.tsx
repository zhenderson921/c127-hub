'use client';

import { useEffect, useRef, useState } from 'react';
import { IconRefresh } from '@/components/live/icons';
import { useLive } from '@/lib/live/store';

const PULL = 72; // how far down, in pixels, counts as "yes, refresh"
const STALE = 5 * 60_000; // away this long, and the hub reads itself again when you come back

/**
 * Keeps a phone's copy of the hub fresh, the way apps do: pull down at the top
 * of a page to read everything again, and it also reads again by itself when
 * you come back to the hub after a while. Nothing typed into a form is lost;
 * only the lists and records behind it are replaced.
 */
export function PullToRefresh() {
  const { refresh } = useLive();
  const [pull, setPull] = useState(0);
  const [busy, setBusy] = useState(false);
  const startY = useRef<number | null>(null);
  const pulled = useRef(0);
  const busyRef = useRef(false);

  useEffect(() => {
    const run = async () => {
      if (busyRef.current) return;
      busyRef.current = true;
      setBusy(true);
      await refresh();
      busyRef.current = false;
      setBusy(false);
    };
    const start = (e: TouchEvent) => {
      const t = e.target as HTMLElement | null;
      // Not while a sheet is open, and not on the map, where a downward drag moves the map.
      const blocked = document.documentElement.dataset.sheet === 'open' || !!t?.closest('.mapboxgl-map, [data-no-pull], [role="dialog"]');
      startY.current = window.scrollY <= 0 && !blocked && e.touches.length === 1 ? e.touches[0].clientY : null;
      pulled.current = 0;
    };
    const move = (e: TouchEvent) => {
      if (startY.current === null) return;
      const dy = e.touches[0].clientY - startY.current;
      if (window.scrollY > 0 || dy < 0) {
        startY.current = null;
        pulled.current = 0;
        setPull(0);
        return;
      }
      pulled.current = Math.min(120, dy * 0.5);
      setPull(pulled.current);
    };
    const end = () => {
      if (pulled.current >= PULL) void run();
      startY.current = null;
      pulled.current = 0;
      setPull(0);
    };
    let hiddenAt = 0;
    const seen = () => {
      if (document.visibilityState === 'hidden') hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > STALE) void run();
    };
    window.addEventListener('touchstart', start, { passive: true });
    window.addEventListener('touchmove', move, { passive: true });
    window.addEventListener('touchend', end);
    window.addEventListener('touchcancel', end);
    document.addEventListener('visibilitychange', seen);
    return () => {
      window.removeEventListener('touchstart', start);
      window.removeEventListener('touchmove', move);
      window.removeEventListener('touchend', end);
      window.removeEventListener('touchcancel', end);
      document.removeEventListener('visibilitychange', seen);
    };
  }, [refresh]);

  const shown = busy ? 56 : pull;
  if (!shown) return null;
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-[var(--topbar)] z-40 flex justify-center lg:hidden" style={{ transform: `translateY(${shown - 44}px)`, opacity: Math.min(1, shown / PULL), transition: busy ? 'transform 0.2s' : 'none' }}>
      <div className="flex h-10 w-10 items-center justify-center rounded-full border border-line bg-white text-brand-dark shadow-lg">
        <IconRefresh className={`h-5 w-5 ${busy ? 'animate-spin' : ''}`} />
        <span className="sr-only">{busy ? 'Getting the latest' : pull >= PULL ? 'Let go to refresh' : 'Pull to refresh'}</span>
      </div>
    </div>
  );
}
