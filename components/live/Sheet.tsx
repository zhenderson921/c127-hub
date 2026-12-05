'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useIsMobile } from '@/lib/live/mobile';

// How many sheets are open, so the page behind stays still until the last one closes.
let openCount = 0;
function lockScroll() {
  openCount += 1;
  document.documentElement.style.overflow = 'hidden';
  document.documentElement.dataset.sheet = 'open';
  return () => {
    openCount -= 1;
    if (openCount <= 0) {
      openCount = 0;
      document.documentElement.style.overflow = '';
      delete document.documentElement.dataset.sheet;
    }
  };
}

/**
 * Anything that opens over the page. On a phone it slides up from the bottom
 * and can be swiped back down; on a computer it is a panel on the right.
 * `tall` takes nearly the whole screen, for long forms.
 */
export function Sheet({ open, onClose, title, children, footer, tall, privateTitle }: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  /** Kept in view at the bottom, such as a Done button. */
  footer?: React.ReactNode;
  tall?: boolean;
  /** The title is somebody's name, so usage tracking leaves it alone. */
  privateTitle?: boolean;
}) {
  const mobile = useIsMobile();
  const [drag, setDrag] = useState(0);
  const start = useRef<number | null>(null);
  const panel = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!open) return;
    const unlock = lockScroll();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      unlock();
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);
  useEffect(() => {
    if (!open) setDrag(0);
  }, [open]);

  if (!open || typeof document === 'undefined') return null;

  // Pull the header down to close, the way sheets work on a phone.
  const grab = mobile
    ? {
        onTouchStart: (e: React.TouchEvent) => { start.current = e.touches[0].clientY; },
        onTouchMove: (e: React.TouchEvent) => { if (start.current !== null) setDrag(Math.max(0, e.touches[0].clientY - start.current)); },
        onTouchEnd: () => {
          if (drag > 90) onClose();
          else setDrag(0);
          start.current = null;
        },
      }
    : {};

  return createPortal(
    <div className="phone-ui fixed inset-0 z-50 flex items-end justify-center lg:items-stretch lg:justify-end" data-sheet>
      <button aria-label="Close" tabIndex={-1} className="anim-fade absolute inset-0 bg-ink/45" onClick={onClose} />
      <aside
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={privateTitle ? 'Details' : title}
        style={drag ? { transform: `translateY(${drag}px)`, transition: 'none' } : { transition: 'transform 0.2s' }}
        className={
          mobile
            ? `anim-sheet relative flex w-full flex-col rounded-t-2xl bg-white shadow-2xl ${tall ? 'h-[94dvh]' : 'max-h-[88dvh]'}`
            : 'anim-drawer relative flex h-full w-full max-w-md flex-col bg-white shadow-2xl'
        }
      >
        <div {...grab} className="shrink-0 touch-none border-b border-line px-4 pb-3 pt-2 lg:touch-auto lg:px-5 lg:py-4">
          <div aria-hidden className="mx-auto mb-2 h-1.5 w-10 rounded-full bg-line lg:hidden" />
          <div className="flex items-center justify-between gap-3">
            <h2 className="min-w-0 truncate font-display text-2xl leading-tight tracking-wide" {...(privateTitle ? { 'data-private': true } : {})}>{title}</h2>
            <button onClick={onClose} className="shrink-0 rounded-full bg-paper px-3.5 py-1.5 text-sm font-semibold text-ink-soft active:bg-line lg:rounded-md lg:border lg:border-line lg:bg-white">Close</button>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 lg:px-5">{children}</div>
        {footer && <div className="shrink-0 border-t border-line px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:px-5">{footer}</div>}
        {!footer && <div className="pb-safe shrink-0" />}
      </aside>
    </div>,
    document.body,
  );
}
