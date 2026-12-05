'use client';

import { useEffect, useState } from 'react';
import { IconSort } from '@/components/live/icons';
import { Sheet } from '@/components/live/Sheet';
import { flip, type SortState } from '@/components/live/sort';
import { useIsMobile } from '@/lib/live/mobile';

// The pieces every list's filters are made of. On a computer they are the
// labelled boxes and dropdowns they always were. On a phone each filter is a
// chip in one row that scrolls sideways, and opens as a sheet from the bottom.

/** Close a dropdown on a click away from it or on Escape. Phones close the sheet themselves. */
export function useAway(ref: React.RefObject<HTMLElement | null>, open: boolean, close: () => void, mobile: boolean) {
  useEffect(() => {
    if (!open || mobile) return;
    const away = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) close(); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc); };
  }, [ref, open, close, mobile]);
}

/** A dropdown under its button on a computer; a sheet on a phone. */
export function Pop({ open, onClose, title, children, className = 'left-0 w-72' }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode; className?: string }) {
  const mobile = useIsMobile();
  if (mobile) {
    return (
      <Sheet open={open} onClose={onClose} title={title} footer={<button type="button" className="btn-primary w-full" onClick={onClose}>Done</button>}>
        {children}
      </Sheet>
    );
  }
  if (!open) return null;
  return <div className={`absolute z-30 mt-1 max-w-[90vw] rounded-md border border-line bg-white shadow-xl ${className}`}>{children}</div>;
}

/** The pill a filter shows as on a phone. `on` when it is narrowing the list. */
export function Chip({ on, children, count, ...rest }: { on?: boolean; count?: number; children: React.ReactNode } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...rest}
      className={`flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-sm font-semibold active:scale-[0.97] ${on ? 'border-brand bg-brand-light text-brand-deep' : 'border-line bg-white text-ink'} ${rest.className ?? ''}`}
    >
      {children}
      {!!count && <span className="num rounded-full bg-brand px-1.5 text-xs leading-5 text-white">{count}</span>}
    </button>
  );
}
const caret = <span aria-hidden className="text-xs text-ink-soft">▾</span>;

/** A filter with one choice. `off` is the value that means "not filtering". */
export function SelectFilter({ id, label, value, onChange, options, off }: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  off: string;
}) {
  const mobile = useIsMobile();
  const [open, setOpen] = useState(false);
  if (!mobile) {
    return (
      <div>
        <label htmlFor={id} className="label">{label}</label>
        <select id={id} className="field" value={value} onChange={(e) => onChange(e.target.value)}>
          {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </div>
    );
  }
  const picked = options.find((o) => o.value === value);
  const on = value !== off;
  return (
    <>
      <Chip on={on} aria-haspopup="dialog" data-track={label} onClick={() => setOpen(true)}>
        {on ? <span className="max-w-[11rem] truncate">{picked?.label ?? label}</span> : label}
        {caret}
      </Chip>
      <Sheet open={open} onClose={() => setOpen(false)} title={label}>
        <ul role="radiogroup" aria-label={label} className="-mx-4 -my-2" data-private>
          {options.map((o) => (
            <li key={o.value}>
              <button
                type="button"
                role="radio"
                aria-checked={o.value === value}
                className="press flex min-h-[48px] w-full items-center justify-between gap-3 px-4 text-left text-[15px]"
                onClick={() => { onChange(o.value); setOpen(false); }}
              >
                <span className={o.value === value ? 'font-semibold text-brand-deep' : ''}>{o.label}</span>
                {o.value === value && <span aria-hidden className="text-brand-dark">✓</span>}
              </button>
            </li>
          ))}
        </ul>
      </Sheet>
    </>
  );
}

/** A tick box on a computer, a chip that switches on and off on a phone. */
export function ToggleFilter({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  const mobile = useIsMobile();
  if (mobile) return <Chip on={on} aria-pressed={on} onClick={() => onChange(!on)}>{label}</Chip>;
  return <label className="flex items-center gap-2 pb-2 text-sm"><input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} />{label}</label>;
}

/** Phones have no column headings to click, so sorting is a chip with the same choices. */
export function SortChip({ options, sort, onSort }: { options: { col: string; label: string }[]; sort: SortState; onSort: (s: SortState) => void }) {
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.col === sort.by);
  return (
    <>
      <Chip aria-haspopup="dialog" data-track="Sort" onClick={() => setOpen(true)} className="md:hidden">
        <IconSort />
        <span className="max-w-[9rem] truncate">{current?.label ?? 'Sort'}</span>
      </Chip>
      <Sheet open={open} onClose={() => setOpen(false)} title="Sort by">
        <ul className="-mx-4 -my-2">
          {options.map((o) => {
            const on = o.col === sort.by;
            return (
              <li key={o.col}>
                <button type="button" aria-pressed={on} className="press flex min-h-[48px] w-full items-center justify-between gap-3 px-4 text-left text-[15px]" onClick={() => onSort(flip(sort, o.col))}>
                  <span className={on ? 'font-semibold text-brand-deep' : ''}>{o.label}</span>
                  {on && <span className="text-xs font-semibold text-brand-dark">{sort.dir === 1 ? 'A to Z, low to high ↑' : 'Z to A, high to low ↓'}</span>}
                </button>
              </li>
            );
          })}
        </ul>
        <p className="mt-4 text-xs text-ink-soft">Tap the one that is picked again to turn it the other way round.</p>
      </Sheet>
    </>
  );
}

/**
 * The top of a list: its search box and its filters. On a computer the
 * filters sit in whatever layout `className` gives. On a phone the search box
 * stays in view as you scroll, with the filters as one row of chips under it.
 */
export function FilterBar({ search, children, className, filtersClassName, after }: {
  search?: React.ReactNode;
  children: React.ReactNode;
  /** The computer layout of the whole bar. */
  className: string;
  /** On a computer, put the filters in their own row with this layout. */
  filtersClassName?: string;
  /** Shown under the filters, such as the chips for what is switched on. */
  after?: React.ReactNode;
}) {
  const mobile = useIsMobile();
  if (!mobile) return <div className={className}>{search}{filtersClassName ? <div className={filtersClassName}>{children}</div> : children}{after}</div>;
  return (
    <div className="sticky top-[var(--topbar)] z-20 rounded-t-lg border-b border-line bg-white/95 backdrop-blur">
      {search && <div className="px-3 pt-3 [&_.label]:sr-only [&_input]:rounded-xl [&_input]:bg-paper">{search}</div>}
      <div className="no-scrollbar flex items-center gap-2 overflow-x-auto px-3 py-2.5">{children}</div>
      {after && <div className="px-3 pb-2.5">{after}</div>}
    </div>
  );
}

export { caret as chipCaret };
