import type { GameCost } from '@svoyak/protocol';
import { CloseButton } from '@/CloseButton';
import { Panel } from '@/Panel';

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
      hint="Every game the server keeps now, empty ones included until they expire, with how many screens are in each; close one, or every empty one at once."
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
