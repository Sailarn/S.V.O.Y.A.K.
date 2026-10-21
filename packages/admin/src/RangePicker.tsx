import { HISTORY_RANGES, type HistoryRange } from '@svoyak/protocol';

export function RangePicker({
  range,
  onPick,
}: {
  range: HistoryRange;
  onPick: (range: HistoryRange) => void;
}) {
  return (
    <div className="flex gap-1 rounded-lg border border-line p-0.5">
      {HISTORY_RANGES.map((each) => (
        <button
          key={each}
          type="button"
          onClick={() => onPick(each)}
          className={`rounded-md px-2.5 py-1 font-mono text-[11px] uppercase ${
            each === range ? 'bg-amber text-room' : 'text-muted hover:text-fg'
          }`}
        >
          {each}
        </button>
      ))}
    </div>
  );
}
