import type { Snapshot } from '@svoyak/protocol';
import { bytes, level } from '@/format';

const GB = 1024 ** 3;

const LEVEL_TEXT = { good: 'text-good', warn: 'text-warn', onair: 'text-onair' } as const;
const LEVEL_BAR = { good: 'bg-good', warn: 'bg-warn', onair: 'bg-onair' } as const;

/** What each tile's number is and how it is counted, on hovering the tile. */
const HINTS = {
  onAir:
    'Games with at least one person connected right now. Below: how many of them are being played (started, not ended), and every game the server keeps, empty ones included until they expire a day after everyone left.',
  people:
    "Open connections to the server right now — every screen: players, hosts, watchers, and screens not in a game (the menu, the join screen), counted as 'elsewhere'.",
  traffic:
    "Bytes the server sent out this calendar month (UTC), what the host's free 100 GB of outbound traffic counts. The bar turns amber and red as it fills; past the traffic brake, the server goes to «No new games» by itself.",
  memory:
    "The big number is the game server's own memory (its Node process). Below: the whole machine's free memory out of its total.",
  delay:
    'How long the server kept messages waiting, since it last started: 99% waited less than the big number, the worst is below. A buzz waits this long at most; under ~50 ms nobody notices.',
  disk: 'Free space on the disk that holds the data folder (rooms, packs, sounds, logs, history).',
  errors:
    'Errors the server caught since it last started; the latest are listed at the bottom of the page, and all go to Sentry.',
} as const;

function Tile({
  label,
  value,
  note,
  tone,
  hint,
}: {
  label: string;
  value: string;
  note: string;
  tone?: string;
  hint: string;
}) {
  return (
    <div title={hint} className="cursor-help rounded-xl border border-line bg-panel/80 p-4">
      <div className="font-mono text-[11px] tracking-[0.2em] text-muted uppercase">{label}</div>
      <div className={`mt-1 font-mono text-3xl font-semibold tabular-nums ${tone ?? 'text-fg'}`}>
        {value}
      </div>
      <div className="mt-1 text-xs text-muted">{note}</div>
    </div>
  );
}

function TrafficTile({ sent, freeGb }: { sent: number | null; freeGb: number }) {
  if (sent === null)
    return (
      <Tile label="Traffic out" value="—" note="counted on the server only" hint={HINTS.traffic} />
    );
  const share = sent / (freeGb * GB);
  const tone = level(share);
  return (
    <div
      title={HINTS.traffic}
      className="cursor-help rounded-xl border border-line bg-panel/80 p-4"
    >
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
      <div className="mt-1 text-xs text-muted">
        {Math.round(share * 100)}% of the free {freeGb} GB
      </div>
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
        hint={HINTS.onAir}
      />
      <Tile
        label="People"
        value={String(stats.connections)}
        note={`${people.players} players · ${people.hosts} hosts · ${people.watchers} watching · ${people.elsewhere} elsewhere`}
        tone={stats.connections > 0 ? 'text-cyan' : 'text-fg'}
        hint={HINTS.people}
      />
      <TrafficTile sent={stats.monthBytesOut} freeGb={stats.budget.freeTrafficGb} />
      <Tile
        label="Memory"
        value={`${stats.memory.serverMb} MB`}
        note={`machine ${stats.memory.freeMb} of ${stats.memory.totalMb} MB free`}
        tone={LEVEL_TEXT[level(memoryShare)]}
        hint={HINTS.memory}
      />
      <Tile
        label="Server delay"
        value={`${stats.waiting.p99Ms} ms`}
        note={`99% under · worst ${stats.waiting.maxMs} ms`}
        tone={LEVEL_TEXT[level(stats.waiting.p99Ms / 100)]}
        hint={HINTS.delay}
      />
      <Tile
        label="Disk"
        value={stats.disk ? `${(stats.disk.freeMb / 1024).toFixed(1)} GB` : '—'}
        note="free"
        tone={LEVEL_TEXT[level(diskShare)]}
        hint={HINTS.disk}
      />
      <Tile
        label="Errors"
        value={String(stats.errors.total)}
        note="since the server started"
        tone={stats.errors.total > 0 ? 'text-onair' : 'text-good'}
        hint={HINTS.errors}
      />
    </div>
  );
}
