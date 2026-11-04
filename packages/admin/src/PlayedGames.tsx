import { type GameRow, RoomGone } from '@svoyak/protocol';
import { ago, span } from '@/format';
import { Panel } from '@/Panel';

const GONE_HOW: Record<RoomGone, string> = {
  [RoomGone.host]: 'closed by host',
  [RoomGone.owner]: 'closed by you',
  [RoomGone.expired]: 'expired',
};

const HEADINGS = [
  'When',
  'Game',
  'PIN',
  'Pack',
  'Rounds',
  'Players',
  'Screens',
  'Length',
  'Media',
  'End',
];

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
    <Panel
      title={`Played · ${games.length}`}
      delay={360}
      hint="Games played on this server, newest first: when it was opened, its pack, the most players and screens at once, and how far it got (round reached of all). Open one for its diagnostics."
    >
      <div className="overflow-x-auto">
        <table className="w-full text-left font-mono text-xs">
          <thead className="text-muted">
            <tr>
              {HEADINGS.map((heading) => (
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
                <td className="py-2 pr-4">{game.peakPlayers}</td>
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
