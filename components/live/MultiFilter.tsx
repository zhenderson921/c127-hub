'use client';

import { useRef, useState } from 'react';
import { Chip, Pop, chipCaret, useAway } from '@/components/live/filters';
import { useIsMobile } from '@/lib/live/mobile';

export type MatchMode = 'any' | 'all' | 'only';
const MODES: { v: MatchMode; label: string }[] = [
  { v: 'any', label: 'Any of these' },
  { v: 'all', label: 'All of these' },
  { v: 'only', label: 'Only these' },
];

/**
 * A filter that takes several values. With `mode`, it can also ask for all of
 * them together, or only them ("pray only" as opposed to "pray and anything").
 * `search` adds a box to narrow a long list of choices.
 */
export function MultiFilter({ id, label, options, value, onChange, mode, onMode, allLabel = 'All', search }: {
  id: string;
  label: string;
  options: { value: string; label: string; count?: number }[];
  value: string[];
  onChange: (v: string[]) => void;
  mode?: MatchMode;
  onMode?: (m: MatchMode) => void;
  allLabel?: string;
  search?: boolean;
}) {
  const mobile = useIsMobile();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const box = useRef<HTMLDivElement>(null);
  useAway(box, open, () => setOpen(false), mobile);
  const picked = options.filter((o) => value.includes(o.value));
  const summary = picked.length === 0 ? allLabel : picked.length === 1 ? picked[0].label : `${picked.length} picked`;
  const modeWord = mode && picked.length > 1 ? (mode === 'all' ? ' (all)' : mode === 'only' ? ' (only)' : ' (any)') : mode === 'only' && picked.length === 1 ? ' only' : '';
  const shown = options.filter((o) => !q.trim() || o.label.toLowerCase().includes(q.trim().toLowerCase()));

  return (
    <div ref={box} className="relative shrink-0 lg:shrink">
      {mobile ? (
        <Chip on={picked.length > 0} aria-haspopup="dialog" data-track={label} onClick={() => setOpen(true)} count={picked.length > 1 ? picked.length : undefined}>
          {picked.length === 1 ? <span className="max-w-[11rem] truncate">{picked[0].label}{modeWord}</span> : label}
          {chipCaret}
        </Chip>
      ) : (
        <>
          <div className="label" id={`${id}-label`}>{label}</div>
          <button
            type="button"
            aria-haspopup="true"
            aria-expanded={open}
            aria-labelledby={`${id}-label`}
            data-track={label}
            className={`field flex min-w-[9rem] items-center justify-between gap-2 text-left ${picked.length ? 'border-brand font-semibold' : ''}`}
            onClick={() => setOpen((o) => !o)}
          >
            <span className="truncate">{summary}{modeWord}</span>
            <span aria-hidden className="text-ink-faint">▾</span>
          </button>
        </>
      )}
      <Pop open={open} onClose={() => setOpen(false)} title={label}>
        <div className="lg:p-2">
          {mode && onMode && (
            <div className="mb-3 grid grid-cols-3 gap-1 lg:mb-2" role="radiogroup" aria-label="Match">
              {MODES.map((m) => (
                <button key={m.v} type="button" role="radio" aria-checked={mode === m.v} className={`rounded px-1.5 py-2 text-xs font-semibold lg:py-1 ${mode === m.v ? 'bg-brand text-white' : 'bg-paper text-ink hover:bg-brand-light'}`} onClick={() => onMode(m.v)}>
                  {m.label}
                </button>
              ))}
            </div>
          )}
          {search && <input aria-label={`Search ${label.toLowerCase()}`} className="field mb-2" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} />}
          <ul className="lg:max-h-72 lg:overflow-y-auto" data-private>
            {shown.map((o) => (
              <li key={o.value}>
                <label className="flex min-h-[46px] cursor-pointer items-center gap-3 rounded px-1.5 text-[15px] hover:bg-paper lg:min-h-0 lg:gap-2 lg:py-1 lg:text-sm">
                  <input type="checkbox" checked={value.includes(o.value)} onChange={(e) => onChange(e.target.checked ? [...value, o.value] : value.filter((v) => v !== o.value))} />
                  <span className="flex-1 truncate">{o.label}</span>
                  {o.count !== undefined && <span className="num text-xs text-ink-soft">{o.count}</span>}
                </label>
              </li>
            ))}
            {shown.length === 0 && <li className="px-1.5 py-2 text-sm text-ink-soft">Nothing matches.</li>}
          </ul>
          {value.length > 0 && <button type="button" className="mt-1 w-full rounded px-1.5 py-2 text-left text-sm font-semibold text-brand-dark hover:bg-paper lg:py-1 lg:text-xs" onClick={() => onChange([])}>Clear</button>}
        </div>
      </Pop>
    </div>
  );
}
