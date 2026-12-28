import { type OpenQuestion, stepsRemain } from '@svoyak/protocol';
import { armsAfterMedia } from '@/screens/game/armAfterMedia';
import type { RoomState } from '@/state/room';

/** Everything a press on the open question's stage can ask for. In a game each one goes to
 *  the server; the editor's preview hands in its own, so nothing pressed there reaches a room. */
export type StageCommands = Pick<
  RoomState,
  | 'buzz'
  | 'passQuestion'
  | 'appeal'
  | 'selectAnswer'
  | 'pointAnswer'
  | 'numberAnswer'
  | 'submitAnswer'
  | 'chooseAnswerer'
  | 'choosePrice'
  | 'placeBid'
  | 'passBid'
  | 'setStake'
  | 'skipWaiting'
  | 'controlMedia'
>;

const nothing = () => undefined;

/** A stage to look at only: no press on it does anything. */
export const NO_COMMANDS: StageCommands = {
  buzz: nothing,
  passQuestion: nothing,
  appeal: nothing,
  selectAnswer: nothing,
  pointAnswer: nothing,
  numberAnswer: nothing,
  submitAnswer: nothing,
  chooseAnswerer: nothing,
  choosePrice: nothing,
  placeBid: nothing,
  passBid: nothing,
  setStake: nothing,
  skipWaiting: nothing,
  controlMedia: nothing,
};

/** What the end of the question's clip moves on to: the next step while there is one, else the
 *  buzzers, the writing or a given floor's clock (D-68, D-80); null when nothing. */
export function afterMedia(open: OpenQuestion): 'nextStep' | 'armBuzzers' | null {
  if (stepsRemain(open)) return 'nextStep';
  return armsAfterMedia({ open, paused: false }) ? 'armBuzzers' : null;
}
