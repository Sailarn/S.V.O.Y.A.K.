import type {
  AllAnswerState,
  OpenQuestion,
  RoomView,
  SeatMark,
  VerdictOutcome,
} from '@svoyak/protocol';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { HoldButton } from '@/components/core/HoldButton';
import { cn } from '@/lib/cn';
import type { HostActions } from '@/screens/game/HostControls';
import { JudgePad } from '@/screens/game/JudgePad';
import { seatAfter, seatOnPad } from '@/screens/game/judgingOrder';
import { PanelTier } from '@/screens/game/PanelTier';
import { seatVerdictAmounts } from '@/screens/game/verdictAmounts';

const MARK_WORDS: Readonly<Record<VerdictOutcome, string>> = {
  right: 'board.judge.accept',
  pass: 'board.judge.pass',
  wrong: 'board.judge.reject',
};

const MARK_COLOURS: Readonly<Record<VerdictOutcome, string>> = {
  right: 'text-green-400',
  pass: 'text-fg-muted',
  wrong: 'text-red-300',
};

/** The host's mark on a seat's row: the verdict, and the multiplier when it is not 1×. */
function MarkBadge({ mark }: { mark: SeatMark }) {
  const { t } = useTranslation();
  return (
    <span className={cn('shrink-0 font-semibold text-sm', MARK_COLOURS[mark.outcome])}>
      {t(MARK_WORDS[mark.outcome])}
      {mark.multiplier === 1 ? null : ` ${mark.multiplier}×`}
    </span>
  );
}

/** What a seat has sent, as the host reads it: its answer, that it is still writing, or that
 *  it sent nothing in time. */
function SentLine({ answer, writing }: { answer: string | null | undefined; writing: boolean }) {
  const { t } = useTranslation();
  if (typeof answer === 'string') {
    return <span className="truncate text-fg text-sm">«{answer}»</span>;
  }
  return (
    <span className="truncate text-fg-muted text-sm">
      {writing ? t('board.everyone.writing') : t('board.judge.noAnswer')}
    </span>
  );
}

/** The host judging an everyone-answers question as its answers come in (D-132): everyone
 *  taking part, each with what they sent and the host's mark, and the judging pad on one of
 *  them — the next without a mark, or whichever row the host taps. A mark is silent and
 *  changeable: the table sees every verdict together, with the answer. While answers are
 *  being written the host may end the writing; after it, sum up — a seat without a mark
 *  wrong. The last mark sums up by itself. */
export function EveryoneJudging({
  room,
  open,
  allAnswer,
  writing,
  actions,
}: {
  room: RoomView;
  open: OpenQuestion;
  allAnswer: AllAnswerState;
  /** Whether answers are still being written. */
  writing: boolean;
  actions: Pick<HostActions, 'onJudgeSeat' | 'onEndWriting' | 'onFinishAnswers'>;
}) {
  const { t } = useTranslation();
  const [chosen, setChosen] = useState<number | null>(null);
  // A pause means the game stands still (D-84): judging stays the host's, ending the writing
  // does not.
  const held = room.game?.pausedSince != null;
  const seats = room.seats.filter((seat) => allAnswer.pending.includes(seat.seat));
  const onPad = seatOnPad(allAnswer, chosen);
  const current = seats.find((seat) => seat.seat === onPad);
  const boardPrice =
    room.game?.rounds[room.game.roundIndex]?.themes[open.themeIndex]?.questions[open.questionIndex]
      ?.price ?? 0;
  const sent = seats.filter((seat) => seat.seat in open.answers).length;

  return (
    <PanelTier>
      <span className="sv-label">
        {writing
          ? t('board.write.progress', { sent, total: seats.length })
          : t('board.everyone.judging')}
      </span>
      <ul className="flex flex-col gap-1">
        {seats.map((seat) => {
          const mark = allAnswer.marks?.[seat.seat];
          return (
            <li key={seat.seat}>
              <button
                type="button"
                aria-pressed={seat.seat === onPad}
                onClick={() => setChosen(seat.seat)}
                className={cn(
                  'flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-md border px-3 py-1.5 text-left',
                  seat.seat === onPad
                    ? 'border-accent bg-surface-2'
                    : 'border-line-subtle hover:bg-surface-2',
                )}
              >
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate font-semibold">{seat.name}</span>
                  <SentLine answer={open.answers[seat.seat]} writing={writing} />
                </span>
                {mark ? <MarkBadge mark={mark} /> : null}
              </button>
            </li>
          );
        })}
      </ul>
      {current ? (
        <JudgePad
          key={current.seat}
          who={current.name}
          // Not sent while the rest still write: most likely answering aloud.
          said={open.answers[current.seat] ?? (writing ? undefined : null)}
          amounts={seatVerdictAmounts(open, {
            seat: current.seat,
            boardPrice,
            penalty: room.rules.penalty,
          })}
          onVerdict={(outcome, multiplier) => {
            actions.onJudgeSeat(current.seat, outcome, multiplier);
            setChosen(seatAfter(allAnswer, current.seat));
          }}
        />
      ) : null}
      <span className="text-fg-muted text-sm">{t('board.everyone.silent')}</span>
      {writing ? (
        <HoldButton size="sm" block disabled={held} onHeld={actions.onEndWriting}>
          {t('board.everyone.endWriting')}
        </HoldButton>
      ) : (
        <>
          <Button variant="secondary" size="md" block onClick={actions.onFinishAnswers}>
            {t('board.everyone.finish')}
          </Button>
          <span className="text-fg-muted text-sm">{t('board.everyone.unmarkedWrong')}</span>
        </>
      )}
    </PanelTier>
  );
}
