import type { GameCost, GameRow } from '@svoyak/protocol';
import { useState } from 'react';
import { ago, span } from '@/format';
import { Panel } from '@/Panel';

const GONE_HOW: Record<string, string> = {
  host: 'closed by host',
  owner: 'closed by you',
  expired: 'expired',
};

/** "2/4" as pips: played rounds lit, the one on in amber. */
function RoundPips({ round }: { round: string | null }) {
  if (round === null) return <span className="font-mono text-xs text-muted">lobby</span>;
  const [on, total] = round.split('/').map(Number);
  return (
    <span className="flex items-center gap-2">
      <span className="flex gap-1">
        {Array.from({ length: total ?? 0 }, (_, index) => (
          <span
            // biome-ignore lint/suspicious/noArrayIndexKey: the pips are the rounds, in order
            key={index}
            className={`h-1.5 w-4 rounded-full ${
              index + 1 < (on ?? 0) ? 'bg-muted' : index + 1 === on ? 'bg-amber' : 'bg-line'
            }`}
          />
        ))}
      </span>
      <span className="font-mono text-xs text-muted">{round}</span>
    </span>
  );
}

/** Closing asks once more: a second press within a few seconds does it. */
function CloseButton({ label, onClose }: { label: string; onClose: () => void }) {
  const [armed, setArmed] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        if (armed) onClose();
        else {
          setArmed(true);
          window.setTimeout(() => setArmed(false), 3000);
        }
      }}
      className={`rounded-md border px-2.5 py-1 font-mono text-[11px] uppercase transition ${
        armed
          ? 'border-onair bg-onair text-room'
          : 'border-line text-muted hover:border-onair hover:text-onair'
      }`}
    >
      {armed ? 'Sure?' : label}
    </button>
  );
}

function LiveCard({
  game,
  onOpen,
  onClose,
}: {
  game: GameCost;
  onOpen: () => void;
  onClose: () => void;
}) {
  const onAir = game.screens > 0;
  return (
    <article className="flex flex-col gap-3 rounded-xl border border-line bg-panel-2/60 p-4 transition hover:border-amber/50">
      <header className="flex items-start justify-between gap-2">
        <button type="button" onClick={onOpen} className="min-w-0 text-left">
          <div className="flex items-center gap-2">
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${onAir ? 'tally bg-onair' : 'bg-line'}`}
            />
            <span className="truncate font-display text-sm font-semibold">{game.name}</span>
          </div>
          <div className="mt-0.5 truncate text-xs text-muted">{game.packName}</div>
        </button>
        <span className="font-mono text-sm tracking-widest text-amber">{game.pin}</span>
      </header>
      <RoundPips round={game.round} />
      <dl className="grid grid-cols-3 gap-2 font-mono text-xs">
        <div>
          <dt className="text-muted">screens</dt>
          <dd className={onAir ? 'text-onair' : ''}>{game.screens}</dd>
        </div>
        <div>
          <dt className="text-muted">media</dt>
          <dd>{game.mediaMb} MB</dd>
        </div>
        <div>
          <dt className="text-muted">updates</dt>
          <dd>{game.updatesMb} MB</dd>
        </div>
      </dl>
      <footer className="flex items-center justify-between">
        <span className="font-mono text-[11px] text-muted uppercase">{game.phase}</span>
        <CloseButton label="Close" onClose={onClose} />
      </footer>
    </article>
  );
}

export function LiveGames({
  games,
  onOpen,
  onClose,
  onCloseEmpty,
}: {
  games: GameCost[];
  onOpen: (roomId: string) => void;
  onClose: (roomId: string) => void;
  onCloseEmpty: () => void;
}) {
  const empty = games.filter((game) => game.screens === 0).length;
  return (
    <Panel
      title={`Games on the server · ${games.length}`}
      delay={300}
      aside={
        empty > 0 ? <CloseButton label={`Close ${empty} empty`} onClose={onCloseEmpty} /> : null
      }
    >
      {games.length === 0 ? (
        <p className="text-sm text-muted">No games right now.</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[...games]
            .sort((left, right) => right.screens - left.screens)
            .map((game) => (
              <LiveCard
                key={game.roomId}
                game={game}
                onOpen={() => onOpen(game.roomId)}
                onClose={() => onClose(game.roomId)}
              />
            ))}
        </div>
      )}
    </Panel>
  );
}

function lengthOf(game: GameRow): string {
  if (game.startedAt === null) return 'never started';
  return span((game.endedAt ?? game.lastSeenAt) - game.startedAt);
}

/** Every game the history keeps, newest first — after its room is long gone. */
export function PlayedGames({
  games,
  onOpen,
}: {
  games: GameRow[];
  onOpen: (roomId: string) => void;
}) {
  return (
    <Panel title={`Played · ${games.length}`} delay={360}>
      <div className="overflow-x-auto">
        <table className="w-full text-left font-mono text-xs">
          <thead className="text-muted">
            <tr>
              {[
                'When',
                'Game',
                'PIN',
                'Pack',
                'Rounds',
                'Peak screens',
                'Length',
                'Media',
                'End',
              ].map((heading) => (
                <th key={heading} className="py-2 pr-4 font-normal whitespace-nowrap">
                  {heading}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {games.map((game) => (
              <tr
                key={game.roomId}
                onClick={() => onOpen(game.roomId)}
                className="cursor-pointer border-t border-line hover:bg-panel-2/60"
              >
                <td className="py-2 pr-4 whitespace-nowrap text-muted">{ago(game.createdAt)}</td>
                <td className="py-2 pr-4 whitespace-nowrap">{game.name}</td>
                <td className="py-2 pr-4 text-amber">{game.pin}</td>
                <td className="max-w-48 truncate py-2 pr-4 text-muted">{game.packName}</td>
                <td className="py-2 pr-4">
                  {game.roundReached ?? '—'}/{game.roundsTotal || '—'}
                </td>
                <td className="py-2 pr-4">{game.peakScreens}</td>
                <td className="py-2 pr-4 whitespace-nowrap">{lengthOf(game)}</td>
                <td className="py-2 pr-4 whitespace-nowrap">
                  {(game.mediaBytes / 1024 ** 2).toFixed(0)} MB
                </td>
                <td className="py-2 pr-4 whitespace-nowrap text-muted">
                  {game.goneHow ? GONE_HOW[game.goneHow] : game.endedAt ? 'ended' : 'on server'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}
