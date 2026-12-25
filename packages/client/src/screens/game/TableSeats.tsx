import { type RoomView, SCORE_REASON_MAX } from '@svoyak/protocol';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { Input } from '@/components/forms/Input';
import { pickTimer } from '@/screens/game/activeTimer';
import { PlayersStrip } from '@/screens/game/PlayersStrip';
import type { SeatHostActions } from '@/screens/game/SeatCard';
import { answeringSeat, seatAnswers } from '@/screens/game/seatAnswers';
import { markedTurn } from '@/screens/game/turnNow';
import { useScoreReason } from '@/screens/game/useScoreReason';
import { useHostEditing } from '@/state/hostEditing';
import { useRoom } from '@/state/room';

/** The seats under the stage, with what the host may do from them: send somebody out, and
 *  — while correcting scores (D-63) — type any seat's score over, under a bar that says so,
 *  takes an optional reason for the feed (handoff: score correction "only gains a reason"),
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
  const { reason, setReason, scoreSet, explain } = useScoreReason();

  const isHost = role === 'host';
  const host: SeatHostActions | undefined = isHost
    ? {
        onKick: kick,
        onAcceptName: acceptName,
        ...(editingScores
          ? {
              onScore: (seat: number, score: number) => {
                setScore(seat, score, reason);
                scoreSet(seat);
              },
            }
          : {}),
      }
    : undefined;

  return (
    <>
      {isHost && editingScores ? (
        <div className="flex shrink-0 flex-col gap-2 rounded-md border border-dashed border-accent px-3 py-1.5">
          <div className="flex items-center gap-2">
            <span className="min-w-0 flex-1 text-fg-secondary text-sm">
              {t('tools.scores.editing')}
            </span>
            <Button
              variant="primary"
              size="sm"
              icon="check"
              onClick={() => {
                explain();
                setReason('');
                setEditing(null);
              }}
            >
              {t('tools.board.done')}
            </Button>
          </div>
          <Input
            label={t('tools.scores.reason')}
            hint={t('tools.scores.reasonHint')}
            value={reason}
            maxLength={SCORE_REASON_MAX}
            onChange={(event) => setReason(event.target.value)}
            onBlur={explain}
          />
        </div>
      ) : null}
      <PlayersStrip
        seats={room.seats}
        leftSeats={room.leftSeats}
        seatCount={room.seatCount}
        mySeat={mySeat}
        turn={markedTurn(room)}
        pickClock={pickTimer(room.game)}
        answers={seatAnswers(room.game?.open)}
        finalists={room.game?.final?.seats ?? null}
        passed={room.game?.open?.passed ?? []}
        answeringSeat={answeringSeat(room.game?.open)}
        appealingSeat={room.game?.open?.appeal?.by ?? null}
        loading={preload && preload.roundIndex === room.game?.roundIndex ? preload.bySeat : {}}
        {...(host ? { host } : {})}
      />
    </>
  );
}
