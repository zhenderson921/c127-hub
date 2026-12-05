import { IconChevron } from '@/components/live/icons';

/**
 * The top of a Live tool page. Same as the shared PageHeader on a computer.
 * On a phone the explanation under the title is left out unless `subOnPhone`
 * is set, so the list or the work starts higher up the screen.
 */
export function PageHeader({ title, sub, children, subOnPhone }: { title: string; sub?: string; children?: React.ReactNode; subOnPhone?: boolean }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-x-3 gap-y-2 lg:mb-6 lg:gap-3">
      <div className="min-w-0">
        <h1 className="font-display text-4xl leading-none tracking-wide text-ink">{title}</h1>
        {sub && <p className={`mt-2 max-w-2xl text-sm text-ink-soft ${subOnPhone ? '' : 'hidden lg:block'}`}>{sub}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

/** The round initials beside a name in a phone list. */
export function Initials({ name, tone = 'brand' }: { name: string; tone?: 'brand' | 'gray' }) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const text = ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() || '?';
  return <span aria-hidden className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold ${tone === 'brand' ? 'bg-brand-light text-brand-deep' : 'bg-paper text-ink-soft'}`}>{text}</span>;
}

/** The arrow at the end of a phone list row, saying it opens something. */
export const RowArrow = () => <IconChevron className="h-4 w-4 shrink-0 text-ink-faint" />;

/** How many are showing, above a list. */
export function Count({ n, of, one, many }: { n: number; of?: number; one: string; many: string }) {
  return (
    <div className="px-4 py-2 text-xs text-ink-soft">
      <span className="num font-semibold text-ink">{n.toLocaleString('en-US')}</span> {n === 1 ? one : many}
      {of !== undefined && of !== n && <> of {of.toLocaleString('en-US')}</>}
    </div>
  );
}
