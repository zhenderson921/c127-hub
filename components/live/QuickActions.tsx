'use client';

import { IconGlobe, IconMail, IconMessage, IconPhone, IconPin } from '@/components/live/icons';
import type { Method } from '@/lib/live/types';

/** Ask the page's contact log to open, ready for this kind of contact. */
export function askToLog(method?: Method) {
  window.dispatchEvent(new CustomEvent('c127:log', { detail: { method } }));
}

/**
 * After someone taps Call, Text or Email and then comes back to the hub, the
 * contact log opens by itself with that method picked, so logging it is one
 * note and one tap. It only fires if they really left the hub and came back.
 */
function logWhenBack(method: Method) {
  let left = false;
  const seen = () => {
    if (document.visibilityState === 'hidden') left = true;
    else if (left) {
      stop();
      askToLog(method);
    }
  };
  const stop = () => {
    document.removeEventListener('visibilitychange', seen);
    clearTimeout(giveUp);
  };
  const giveUp = setTimeout(stop, 30 * 60_000);
  document.addEventListener('visibilitychange', seen);
}

const digits = (phone: string) => phone.replace(/[^\d+]/g, '');
/** Opens the phone's maps app with directions to the address. */
export const directionsUrl = (address: string) => `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address)}`;

/**
 * The row of big buttons under a record's name on a phone: call, text, email,
 * directions, website. Whatever the record has. `who` is the first name of the
 * person the phone and email belong to, when the record is a family.
 */
export function QuickActions({ phone, email, address, website, who }: { phone?: string; email?: string; address?: string; website?: string; who?: string }) {
  const items = [
    phone && { key: 'call', label: 'Call', sub: who, href: `tel:${digits(phone)}`, icon: IconPhone, log: 'Call' as Method },
    phone && { key: 'text', label: 'Text', href: `sms:${digits(phone)}`, icon: IconMessage, log: 'Text' as Method },
    email && { key: 'email', label: 'Email', href: `mailto:${email}`, icon: IconMail, log: 'Email' as Method },
    address && { key: 'map', label: 'Directions', href: directionsUrl(address), icon: IconPin, out: true },
    website && { key: 'web', label: 'Website', href: website, icon: IconGlobe, out: true },
  ].filter((x): x is Exclude<typeof x, false | '' | undefined> => !!x);
  if (!items.length) return null;
  return (
    <div className="mt-3 grid auto-cols-fr grid-flow-col gap-2 lg:hidden" data-private>
      {items.map((a) => (
        <a
          key={a.key}
          href={a.href}
          {...('out' in a ? { target: '_blank', rel: 'noreferrer' } : {})}
          onClick={() => { if ('log' in a && a.log) logWhenBack(a.log); }}
          className={`flex h-[3.75rem] min-w-0 flex-col items-center justify-center rounded-xl border border-line bg-white px-0.5 font-semibold text-brand-deep shadow-sm active:bg-brand-light ${items.length > 4 ? 'text-[11px]' : 'text-xs'}`}
        >
          <a.icon className="h-5 w-5" />
          <span className="mt-0.5 max-w-full truncate leading-tight">{a.label}</span>
          {'sub' in a && a.sub && <span className="max-w-full truncate px-1 text-[10px] font-normal leading-tight text-ink-soft">{a.sub}</span>}
        </a>
      ))}
    </div>
  );
}
