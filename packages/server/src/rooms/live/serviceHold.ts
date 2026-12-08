import { ServiceMode } from '@svoyak/protocol';
import { onServiceChange } from '../../control/service.ts';
import { pauseGame } from '../game/pause.ts';
import { PauseCause } from '../game/pauseTotals.ts';
import { note } from '../room.ts';
import { everyRoom } from '../store.ts';
import { commit } from './session.ts';
import { scheduleShow } from './show.ts';

/** Pausing the server (D-169) pauses every game running on it, each table told why; the
 *  hosts resume them once the owner opens it again. Returns what stops it. */
export function holdGamesWhenPaused(): () => void {
  return onServiceChange((state) => {
    if (state.mode !== ServiceMode.paused) return;
    for (const room of everyRoom()) {
      if (!room.game || room.endedAt !== null || !pauseGame(room.game, Date.now(), PauseCause.auto))
        continue;
      note(room, { kind: 'event', who: '', event: 'serverPaused' });
      commit(room);
      scheduleShow(room);
    }
  });
}
