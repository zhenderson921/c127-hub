'use client';

import { useEffect, useState } from 'react';
import { IconShare } from '@/components/live/icons';
import { useInstall } from '@/lib/live/install';
import { useIsMobile, useStandalone } from '@/lib/live/mobile';

const KEY = 'c127.installHint';

/** The steps to put the hub on this phone's home screen, worded for the phone in hand. */
export function InstallSteps({ onDone }: { onDone?: () => void }) {
  const { kind, install } = useInstall();
  if (kind === 'prompt') {
    return <button className="btn-primary w-full rounded-xl" onClick={async () => { if (await install()) onDone?.(); }}>Add to my home screen</button>;
  }
  if (kind === 'ios') {
    return (
      <ol className="space-y-1.5 text-sm text-ink">
        <li className="flex items-center gap-2"><span className="num flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand text-xs font-bold text-white">1</span><span>Tap <IconShare className="inline h-5 w-5 align-text-bottom text-brand-dark" /> <strong>Share</strong> in your browser&rsquo;s bar.</span></li>
        <li className="flex items-center gap-2"><span className="num flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand text-xs font-bold text-white">2</span><span>Scroll down and tap <strong>Add to Home Screen</strong>.</span></li>
        <li className="flex items-center gap-2"><span className="num flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand text-xs font-bold text-white">3</span><span>Tap <strong>Add</strong>. Open the hub from its new icon and sign in once.</span></li>
      </ol>
    );
  }
  return <p className="text-sm text-ink">Open your browser&rsquo;s menu (the three dots) and tap <strong>Add to Home screen</strong> or <strong>Install app</strong>.</p>;
}

/**
 * A card on Today, on a phone that is still using the hub in a browser tab:
 * how to put it on the home screen. It goes away for good when dismissed or
 * once the hub is opened from the home screen.
 */
export function InstallHint() {
  const mobile = useIsMobile();
  const standalone = useStandalone();
  const [hidden, setHidden] = useState(true);
  useEffect(() => {
    try {
      setHidden(localStorage.getItem(KEY) === 'no');
    } catch {
      setHidden(false);
    }
  }, []);
  if (!mobile || standalone || hidden) return null;
  const dismiss = () => {
    setHidden(true);
    try {
      localStorage.setItem(KEY, 'no');
    } catch {
      // Private windows: it just shows again next time.
    }
  };
  return (
    <section aria-label="Add the hub to your home screen" className="mb-4 rounded-xl border border-brand-mid bg-brand-light p-4">
      <div className="flex items-start gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icons/icon-192.png" alt="" className="h-12 w-12 shrink-0 rounded-xl shadow" />
        <div className="min-w-0">
          <h2 className="text-[15px] font-bold leading-snug">Put the hub on your home screen</h2>
          <p className="mt-0.5 text-sm text-ink-soft">It opens full screen like any other app, one tap from your phone&rsquo;s home screen.</p>
        </div>
      </div>
      <div className="mt-3"><InstallSteps onDone={dismiss} /></div>
      <button className="mt-3 text-sm font-semibold text-brand-deep underline" onClick={dismiss}>Not now</button>
    </section>
  );
}
