import type { ModuleViewer } from '@svoyak/protocol';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { TablePlayer } from '@/lib/modules/tableTypes';

/** The test table's seats: two players, named in the screen's language. */
const TEST_SEATS = [1, 2] as const;

/** The test table's players, «Player 1» and «Player 2» in the screen's language. */
export function useTestPlayers(): TablePlayer[] {
  const { t } = useTranslation();
  return useMemo(
    () => TEST_SEATS.map((seat) => ({ seat, name: t('moduleTest.player', { seat }), pic: null })),
    [t],
  );
}

/** Every copy of the module at the test table: the host's is the brain, then two players and a
 *  watcher. The author looks through one at a time; `label` is its i18n key. */
export const COPIES: { id: string; label: string; viewer: ModuleViewer }[] = [
  { id: 'host', label: 'moduleTest.host', viewer: { role: 'host', seat: null, brain: true } },
  ...TEST_SEATS.map((seat) => ({
    id: `seat-${seat}`,
    label: 'moduleTest.player',
    viewer: { role: 'player' as const, seat, brain: false },
  })),
  {
    id: 'watcher',
    label: 'moduleTest.watcher',
    viewer: { role: 'watcher', seat: null, brain: false },
  },
];
