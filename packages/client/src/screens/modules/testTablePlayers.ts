import type { ModuleViewer } from '@svoyak/protocol';
import type { TablePlayer } from '@/lib/modules/tableTypes';

/** The test table: the host's copy is the brain, two players, the TV (§9). */
export const TEST_PLAYERS: TablePlayer[] = [
  { seat: 1, name: 'Оксана', pic: null },
  { seat: 2, name: 'Петро', pic: null },
];
/** Every copy of the module at the test table; the author looks through one at a time. */
export const COPIES: { id: string; label: string; viewer: ModuleViewer }[] = [
  { id: 'host', label: 'moduleTest.host', viewer: { role: 'host', seat: null, brain: true } },
  { id: 'seat-1', label: 'Оксана', viewer: { role: 'player', seat: 1, brain: false } },
  { id: 'seat-2', label: 'Петро', viewer: { role: 'player', seat: 2, brain: false } },
  { id: 'tv', label: 'moduleTest.tv', viewer: { role: 'watcher', seat: null, brain: false } },
];
