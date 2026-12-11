import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TableEvent, TablePlayer } from '@/lib/modules/tableTypes';
import { useTestPlayers } from '@/screens/modules/testTablePlayers';

/** One thing a test table said, numbered in the order it came. */
export interface NumberedEvent {
  id: number;
  event: TableEvent;
}

/** What a test table says as it plays — its result, what it refused, what the module's own
 *  code threw — kept in order, and cleared for a new run. */
export function useTableEvents() {
  const [events, setEvents] = useState<NumberedEvent[]>([]);
  const add = useCallback(
    (event: TableEvent) => setEvents((earlier) => [...earlier, { id: earlier.length, event }]),
    [],
  );
  const clear = useCallback(() => setEvents([]), []);
  return { events, add, clear };
}

/** A result's points, seat by seat: «Player 1 +100, Player 2 -50». */
function scoresLine(
  result: Extract<TableEvent, { kind: 'result' }>,
  players: TablePlayer[],
): string {
  return result.scores
    .map((score) => {
      const name = players.find((player) => player.seat === score.seat)?.name ?? score.seat;
      return `${name} ${score.delta > 0 ? '+' : ''}${score.delta}`;
    })
    .join(', ');
}

/** The table's events, the result in green and every problem in red — written for the author
 *  to paste into the chat that made the module. */
export function TableEvents({ events }: { events: NumberedEvent[] }) {
  const { t } = useTranslation();
  const players = useTestPlayers();
  if (events.length === 0) return null;
  const lineOf = (event: TableEvent) => {
    if (event.kind === 'result') {
      return t('moduleTest.result', { summary: event.summary, scores: scoresLine(event, players) });
    }
    const key = event.kind === 'threw' ? 'moduleTest.threw' : 'moduleTest.refused';
    return t(key, { copy: event.copy, reason: event.reason });
  };
  return (
    <ul className="flex flex-col gap-1 text-sm">
      {events.map(({ id, event }) => (
        <li key={id} className={event.kind === 'result' ? 'text-green-300' : 'text-red-300'}>
          {lineOf(event)}
        </li>
      ))}
    </ul>
  );
}
