import type { HistoryRange } from '@svoyak/protocol';
import { exportLinks } from '@/api';

const LINK = 'font-mono text-[11px] uppercase text-muted hover:text-fg';

/** The history to keep (D-169): the chosen range's minutes, and every game, as CSV. */
export function Exports({ range }: { range: HistoryRange }) {
  return (
    <span className="flex gap-3">
      <a href={exportLinks.samples(range)} className={LINK}>
        Minutes CSV
      </a>
      <a href={exportLinks.games} className={LINK}>
        Games CSV
      </a>
    </span>
  );
}
