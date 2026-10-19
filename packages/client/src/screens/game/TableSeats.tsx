import type { RoomView } from '@svoyak/protocol';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { pickTimer } from '@/screens/game/activeTimer';
import { PlayersStrip } from '@/screens/game/PlayersStrip';
import type { SeatHostActions } from '@/screens/game/SeatCard';
import { answeringSeat, seatAnswers } from '@/screens/game/seatAnswers';
import { useHostEditing } from '@/state/hostEditing';
import { useRoom } from '@/state/room';

/** The seats under the stage, with what the host may do from them: send somebody out, and
 *  — while correcting scores (D-63) — type any seat's score over, under a bar that says so
 *  and ends it. */
export function TableSeats({ room }: { room: RoomView }) {
  const { t } = useTranslation();
  const role = useRoom((state) => state.role);
  const mySeat = useRoom((state) => state.seat);
  const kick = useRoom((state) => state.kick);
  const acceptName = useRoom((state) => state.acceptName);
  const setScore = useRoom((state) => state.setScore);
  const editingScores = useHostEditing((state) => state.editing === 'scores');
  const setEditing = useHostEditing((state) => state.setEditing);
  const preload = useRoom((state) => state.preload);

  const isHost = role === 'host';
  const host: SeatHostActions | undefined = isHost
    ? { onKick: kick, onAcceptName: acceptName, ...(editingScores ? { onScore: setScore } : {}) }
    : undefined;

  return (
    <>
      {isHost && editingScores ? (
        <div className="flex shrink-0 items-center gap-2 rounded-md border border-dashed border-accent px-3 py-1.5">
          <span className="min-w-0 flex-1 text-fg-secondary text-sm">
            {t('tools.scores.editing')}
          </span>
          <Button variant="primary" size="sm" icon="check" onClick={() => setEditing(null)}>
            {t('tools.board.done')}
          </Button>
        </div>
      ) : null}
      <PlayersStrip
        seats={room.seats}
        seatCount={room.seatCount}
        mySeat={mySeat}
        pickerSeat={room.game?.pickerSeat ?? null}
        pickClock={pickTimer(room.game)}
        answers={seatAnswers(room.game?.open)}
        finalists={room.game?.final?.seats ?? null}
        passed={room.game?.open?.passed ?? []}
        answeringSeat={answeringSeat(room.game?.open)}
        loading={preload && preload.roundIndex === room.game?.roundIndex ? preload.bySeat : {}}
        {...(host ? { host } : {})}
      />
    </>
  );
}
