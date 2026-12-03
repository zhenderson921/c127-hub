'use client';

import { useEffect, useRef, useState } from 'react';

export type MatchMode = 'any' | 'all' | 'only';
const MODES: { v: MatchMode; label: string }[] = [
  { v: 'any', label: 'Any of these' },
  { v: 'all', label: 'All of these' },
  { v: 'only', label: 'Only these' },
];

/**
 * A filter that takes several values. With `mode`, it can also ask for all of
 * them together, or only them ("pray only" as opposed to "pray and anything").
 */
export function MultiFilter({ id, label, options, value, onChange, mode, onMode, allLabel = 'All' }: {
  id: string;
  label: string;
  options: { value: string; label: string; count?: number }[];
  value: string[];
  onChange: (v: string[]) => void;
  mode?: MatchMode;
  onMode?: (m: MatchMode) => void;
  allLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
  }, [open]);
  const picked = options.filter((o) => value.includes(o.value));
  const summary = picked.length === 0 ? allLabel : picked.length === 1 ? picked[0].label : `${picked.length} picked`;
  const modeWord = mode && picked.length > 1 ? (mode === 'all' ? ' (all)' : mode === 'only' ? ' (only)' : ' (any)') : mode === 'only' && picked.length === 1 ? ' only' : '';

  return (
    <div ref={box} className="relative">
      <div className="label" id={`${id}-label`}>{label}</div>
      <button
        type="button"
        aria-haspopup="true"
        aria-expanded={open}
        aria-labelledby={`${id}-label`}
        className={`field flex min-w-[9rem] items-center justify-between gap-2 text-left ${picked.length ? 'border-brand font-semibold' : ''}`}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="truncate">{summary}{modeWord}</span>
        <span aria-hidden className="text-ink-faint">▾</span>
      </button>
      {open && (
        <div className="absolute left-0 z-30 mt-1 w-72 max-w-[90vw] rounded-md border border-line bg-white p-2 shadow-lg">
          {mode && onMode && (
            <div className="mb-2 grid grid-cols-3 gap-1" role="radiogroup" aria-label="Match">
              {MODES.map((m) => (
                <button key={m.v} type="button" role="radio" aria-checked={mode === m.v} className={`rounded px-1.5 py-1 text-xs font-semibold ${mode === m.v ? 'bg-brand text-white' : 'bg-paper text-ink hover:bg-brand-light'}`} onClick={() => onMode(m.v)}>
                  {m.label}
                </button>
              ))}
            </div>
          )}
          <ul className="max-h-72 overflow-y-auto">
            {options.map((o) => (
              <li key={o.value}>
                <label className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-sm hover:bg-paper">
                  <input type="checkbox" checked={value.includes(o.value)} onChange={(e) => onChange(e.target.checked ? [...value, o.value] : value.filter((v) => v !== o.value))} />
                  <span className="flex-1 truncate">{o.label}</span>
                  {o.count !== undefined && <span className="num text-xs text-ink-soft">{o.count}</span>}
                </label>
              </li>
            ))}
          </ul>
          {value.length > 0 && <button type="button" className="mt-1 w-full rounded px-1.5 py-1 text-left text-xs font-semibold text-brand-dark hover:bg-paper" onClick={() => onChange([])}>Clear</button>}
        </div>
      )}
    </div>
  );
}
