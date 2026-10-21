import type { Snapshot } from '@svoyak/protocol';
import { bytes, level } from '@/format';

/** The free traffic out a month on the Azure account. */
const FREE_MONTHLY_BYTES = 100 * 1024 ** 3;

const LEVEL_TEXT = { good: 'text-good', warn: 'text-warn', onair: 'text-onair' } as const;
const LEVEL_BAR = { good: 'bg-good', warn: 'bg-warn', onair: 'bg-onair' } as const;

function Tile({
  label,
  value,
  note,
  tone,
}: {
  label: string;
  value: string;
  note: string;
  tone?: string;
}) {
  return (
    <div className="rounded-xl border border-line bg-panel/80 p-4">
      <div className="font-mono text-[11px] tracking-[0.2em] text-muted uppercase">{label}</div>
      <div className={`mt-1 font-mono text-3xl font-semibold tabular-nums ${tone ?? 'text-fg'}`}>
        {value}
      </div>
      <div className="mt-1 text-xs text-muted">{note}</div>
    </div>
  );
}

function TrafficTile({ sent }: { sent: number | null }) {
  if (sent === null)
    return <Tile label="Traffic out" value="—" note="counted on the server only" />;
  const share = sent / FREE_MONTHLY_BYTES;
  const tone = level(share);
  return (
    <div className="rounded-xl border border-line bg-panel/80 p-4">
      <div className="font-mono text-[11px] tracking-[0.2em] text-muted uppercase">
        Traffic this month
      </div>
      <div className={`mt-1 font-mono text-3xl font-semibold tabular-nums ${LEVEL_TEXT[tone]}`}>
        {bytes(sent)}
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line">
        <div
          className={`h-full ${LEVEL_BAR[tone]}`}
          style={{ width: `${Math.min(100, share * 100)}%` }}
        />
      </div>
      <div className="mt-1 text-xs text-muted">{Math.round(share * 100)}% of the free 100 GB</div>
    </div>
  );
}

/** The server at a glance: what is on, what it costs, how it holds. */
export function Tiles({ stats }: { stats: Snapshot }) {
  const memoryShare = 1 - stats.memory.freeMb / stats.memory.totalMb;
  const diskShare = stats.disk ? 1 - stats.disk.freeMb / stats.disk.totalMb : 0;
  const people = stats.people;
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
      <Tile
        label="On air"
        value={String(stats.rooms.occupied)}
        note={`${stats.rooms.playing} playing · ${stats.rooms.total} games kept`}
        tone={stats.rooms.occupied > 0 ? 'text-onair' : 'text-fg'}
      />
      <Tile
        label="People"
        value={String(stats.connections)}
        note={`${people.players} players · ${people.hosts} hosts · ${people.watchers} watching · ${people.elsewhere} elsewhere`}
        tone={stats.connections > 0 ? 'text-cyan' : 'text-fg'}
      />
      <TrafficTile sent={stats.monthBytesOut} />
      <Tile
        label="Memory"
        value={`${stats.memory.serverMb} MB`}
        note={`machine ${stats.memory.freeMb} of ${stats.memory.totalMb} MB free`}
        tone={LEVEL_TEXT[level(memoryShare)]}
      />
      <Tile
        label="Server delay"
        value={`${stats.waiting.p99Ms} ms`}
        note={`99% under · worst ${stats.waiting.maxMs} ms`}
        tone={LEVEL_TEXT[level(stats.waiting.p99Ms / 100)]}
      />
      <Tile
        label="Disk"
        value={stats.disk ? `${(stats.disk.freeMb / 1024).toFixed(1)} GB` : '—'}
        note="free"
        tone={LEVEL_TEXT[level(diskShare)]}
      />
      <Tile
        label="Errors"
        value={String(stats.errors.total)}
        note="since the server started"
        tone={stats.errors.total > 0 ? 'text-onair' : 'text-good'}
      />
    </div>
  );
}
