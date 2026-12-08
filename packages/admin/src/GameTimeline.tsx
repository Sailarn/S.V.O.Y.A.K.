import { useEffect, useState } from 'react';
import { admin, exportLinks } from '@/api';
import { type TimelineRow, timelineOf } from '@/timeline';

/** What the timeline shows first: the game's own story, not every screen's chatter. */
const STORY_KINDS = ['move', 'flow', 'clock', 'feed', 'buzz', 'pass', 'tap'];

/** A game's whole log, line by line (D-207): every move with the clocks as they stood, every
 *  step of a question's life, every clock — narrowed by kind, and the file to download. */
export function GameTimeline({ roomId }: { roomId: string }) {
  const [rows, setRows] = useState<TimelineRow[] | null>(null);
  const [shown, setShown] = useState<Set<string>>(new Set(STORY_KINDS));

  useEffect(() => {
    admin
      .log(roomId)
      .then((log) => setRows(timelineOf(log)))
      .catch(() => setRows([]));
  }, [roomId]);

  const kinds = [...new Set((rows ?? []).map((row) => row.kind))].sort();
  const toggle = (kind: string) =>
    setShown((current) => {
      const next = new Set(current);
      if (next.has(kind)) next.delete(kind);
      else next.add(kind);
      return next;
    });

  return (
    <section className="mt-6">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="font-mono text-[11px] tracking-[0.25em] text-muted uppercase">
          Timeline · {rows?.length ?? '…'} lines
        </h3>
        <a
          href={exportLinks.gameLog(roomId)}
          className="font-mono text-xs text-amber hover:underline"
        >
          Download the log
        </a>
      </div>
      <div className="mb-3 flex flex-wrap gap-1">
        {kinds.map((kind) => (
          <button
            key={kind}
            type="button"
            onClick={() => toggle(kind)}
            className={`rounded border px-2 py-0.5 font-mono text-[11px] ${
              shown.has(kind) ? 'border-amber text-amber' : 'border-line text-muted'
            }`}
          >
            {kind}
          </button>
        ))}
      </div>
      <ol className="max-h-[60vh] overflow-y-auto font-mono text-[11px] leading-5">
        {(rows ?? [])
          .filter((row) => shown.has(row.kind))
          .map((row, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: the log is in order and never reorders
            <li key={index} className="border-t border-line py-0.5">
              <span className="text-muted">{row.time}</span>{' '}
              <span className="text-amber">{row.kind}</span> {row.text}
            </li>
          ))}
      </ol>
    </section>
  );
}
