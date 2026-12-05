'use client';

import { useEffect, useState } from 'react';

// Putting the hub on a phone's home screen. Android's browsers hand the page
// an "install" prompt it can show later; iPhones have no such thing, so there
// the person is shown where the button is.

interface InstallPrompt extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}
let deferred: InstallPrompt | null = null;
const waiting = new Set<() => void>();
if (typeof window !== 'undefined') {
  // This fires once, soon after the page loads, so it is caught here rather than in a component.
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as InstallPrompt;
    waiting.forEach((fn) => fn());
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    waiting.forEach((fn) => fn());
  });
}

export type InstallKind = 'prompt' | 'ios' | 'other';

/** How this phone installs the hub, and a function that shows the browser's own prompt when there is one. */
export function useInstall(): { kind: InstallKind; install: () => Promise<boolean> } {
  const [, bump] = useState(0);
  const [ios, setIos] = useState(false);
  useEffect(() => {
    const on = () => bump((n) => n + 1);
    waiting.add(on);
    setIos(/iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
    return () => { waiting.delete(on); };
  }, []);
  return {
    kind: deferred ? 'prompt' : ios ? 'ios' : 'other',
    install: async () => {
      if (!deferred) return false;
      await deferred.prompt();
      const { outcome } = await deferred.userChoice;
      deferred = null;
      bump((n) => n + 1);
      return outcome === 'accepted';
    },
  };
}
