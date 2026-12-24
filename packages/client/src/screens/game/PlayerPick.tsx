import { Avatar } from '@/components/core/Avatar';
import { cn } from '@/lib/cn';
import { scoreText } from '@/screens/game/scoreText';

/** Somebody who may be chosen: their seat, how the table knows them, and a word on what
 *  choosing them means when it is not the plain choice. */
export interface PickedPlayer {
  seat: number;
  name: string;
  pic: string | null;
  score?: number;
  note?: string;
}

/** The most players a phone lists one to a row, their names whole; more go two to a row. */
const ONE_TO_A_ROW = 4;

/** Choosing a player, the same wherever the game asks for one: who gets a cat, who strikes
 *  first of those tied, whom a module's player names. Each is a card a thumb can't miss, with
 *  the picture, the name and the score to decide by. */
export function PlayerPick({
  players,
  onPick,
}: {
  players: PickedPlayer[];
  onPick: (seat: number) => void;
}) {
  const phoneWidth =
    players.length <= ONE_TO_A_ROW ? 'phone:w-full' : 'phone:w-[calc(50%-0.25rem)] phone:text-sm';

  return (
    <ul className="flex w-full max-w-3xl flex-wrap justify-center gap-2">
      {players.map((player) => (
        <li key={player.seat} className={cn('flex desk:w-60', phoneWidth)}>
          <button
            type="button"
            onClick={() => onPick(player.seat)}
            className="flex min-h-16 w-full cursor-pointer items-center gap-3 rounded-md border border-line bg-surface-3 p-2 text-left shadow-[var(--inner-top)] transition-colors duration-(--dur-fast) hover:border-accent hover:bg-ink-700 active:bg-ink-600"
          >
            <Avatar src={player.pic} alt="" />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="line-clamp-2 break-words font-semibold leading-tight">
                {player.name}
              </span>
              <span className="flex flex-wrap items-baseline gap-x-2 text-sm">
                {player.score === undefined ? null : (
                  <span className="font-mono text-gold-300 tabular-nums">
                    {scoreText(player.score)}
                  </span>
                )}
                {player.note ? <span className="text-fg-secondary">{player.note}</span> : null}
              </span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
