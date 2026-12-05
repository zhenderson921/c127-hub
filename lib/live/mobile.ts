'use client';

import { useSyncExternalStore } from 'react';

// The Live tool changes shape below this width: a tab bar in place of the
// sidebar, sheets in place of dropdowns, and cards in place of tables.
const PHONE = '(max-width: 1023px)';
const STANDALONE = '(display-mode: standalone)';

function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const m = window.matchMedia(query);
      m.addEventListener('change', onChange);
      return () => m.removeEventListener('change', onChange);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** True on phones and tablets held upright. */
export const useIsMobile = () => useMedia(PHONE);

/** True when the hub was opened from the home screen, where there is no browser bar. */
export function useStandalone(): boolean {
  const media = useMedia(STANDALONE);
  // iPhones before 2023 only say so through this older flag.
  const ios = typeof navigator !== 'undefined' && (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return media || ios;
}
