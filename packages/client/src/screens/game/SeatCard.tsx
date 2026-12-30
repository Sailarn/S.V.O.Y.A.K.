import type { SeatView } from '@svoyak/protocol';
import { useTranslation } from 'react-i18next';
import { Avatar } from '@/components/core/Avatar';
import { Icon } from '@/components/core/Icon';
import { IconButton } from '@/components/core/IconButton';
import { cn } from '@/lib/cn';
import { AnswerChip } from '@/screens/game/AnswerChip';
import type { StageClock } from '@/screens/game/activeTimer';
import { AnsweringRing, AppealRing, PickRing } from '@/screens/game/PickRing';
import { PressTime } from '@/screens/game/PressTime';
import { playerBorderClass } from '@/screens/game/playerColor';
import { ScoreInput } from '@/screens/game/ScoreInput';
import { type SeatMark, SeatMarks } from '@/screens/game/SeatMarks';
import type { SeatAnswer } from '@/screens/game/seatAnswers';
import { Name, Score, Tile } from '@/screens/game/seatTile';
import type { TurnAction } from '@/screens/game/turnNow';

/** What only the host can do from the strip: send somebody out, take a player's new name as
 *  their seat's own, and — while correcting scores — type a seat's score over. */
export interface SeatHostActions {
  onKick: (seat: number) => void;
  onAcceptName: (seat: number) => void;
  onScore?: (seat: number, score: number) => void;
}

export function SeatCard({
  seat,
  mine,
  left = false,
  turn,
  pickClock,
  host,
  answer,
  sittingOut = false,
  passed = false,
  answering = false,
  appealing = false,
  loading,
}: {
  seat: SeatView;
  mine: boolean;
  /** Its player has gone and the seat is anyone's (D-233): the card only says who it was. */
  left?: boolean;
  /** What the table waits on this seat to do, when it is their turn. */
  turn?: TurnAction;
  /** The picker's clock, on the picker's seat while the board waits on them. */
  pickClock?: StageClock;
  host?: SeatHostActions;
  /** Its answer to the open question, as far as this viewer may see it (D-72). */
  answer?: SeatAnswer;
  /** The final is on and this seat is not in it (D-73): still here, greyed and labelled. */
  sittingOut?: boolean;
  /** Passed on the open question (D-82): greyed, with the pass mark. */
  passed?: boolean;
  /** Holds the floor on the open question: ringed for everyone to see. */
  answering?: boolean;
  /** Is appealing a verdict on it (D-151): ringed in the appeal's violet. */
  appealing?: boolean;
  /** How far this seat has loaded the round's media, in percent (D-134); shown until done. */
  loading?: number;
}) {
  const { t } = useTranslation();
  const marks: SeatMark[] = [
    ...(turn ? [{ icon: 'hand', tone: 'turn', label: t(`seat.turns.${turn}`) } as const] : []),
    ...(seat.ready ? [{ icon: 'check', tone: 'ready', label: t('seat.ready') } as const] : []),
    ...(seat.away
      ? [{ icon: 'wifi-off', tone: 'away', label: t(left ? 'seat.left' : 'seat.away') } as const]
      : []),
    ...(seat.hidden ? [{ icon: 'eye', tone: 'away', label: t('seat.hidden') } as const] : []),
    ...(passed ? [{ icon: 'circle-slash', tone: 'passed', label: t('seat.passed') } as const] : []),
  ];
  const gone = seat.away || seat.hidden;

  return (
    <Tile state={gone ? 'gone' : passed ? 'passed' : null}>
      {pickClock?.deadline != null ? <PickRing clock={pickClock} /> : null}
      {answering ? <AnsweringRing /> : null}
      {appealing ? <AppealRing /> : null}
      <span className={cn('w-13 shrink-0', sittingOut && 'opacity-50')}>
        <Avatar
          src={seat.pic}
          alt={seat.name}
          size="fluid"
          className={cn('border-2', playerBorderClass(seat.color))}
        />
      </span>
      <Name mine={mine}>{seat.name}</Name>
      {seat.boundName ? (
        <span className="flex w-full items-center justify-center gap-0.5">
          <span className="min-w-0 truncate text-center text-2xs text-fg-muted line-through">
            {seat.boundName}
          </span>
          {host ? (
            <IconButton
              icon="check"
              label={t('seat.acceptName', { name: seat.name })}
              variant="quiet"
              size="sm"
              className="size-5 shrink-0"
              onClick={() => host.onAcceptName(seat.seat)}
            />
          ) : null}
        </span>
      ) : null}
      {host?.onScore ? (
        <ScoreInput
          // A fresh field whenever the score moves under it, so it never shows a stale draft.
          key={seat.score}
          name={seat.name}
          value={seat.score}
          onChange={(score) => host.onScore?.(seat.seat, score)}
        />
      ) : (
        <Score value={seat.score} />
      )}
      {answer?.pressMs !== undefined ? <PressTime ms={answer.pressMs} /> : null}
      {answer && (answer.verdict || answer.text !== undefined) ? (
        <AnswerChip answer={answer} />
      ) : null}
      {loading !== undefined && loading < 100 ? (
        <span
          className="flex w-full items-center justify-center gap-1 text-2xs text-fg-muted tabular-nums"
          title={t('seat.loading', { percent: loading })}
        >
          <Icon name="download" size={12} />
          {loading}%
        </span>
      ) : null}
      {sittingOut ? (
        <span className="w-full truncate text-center text-2xs text-fg-muted">
          {t('board.final.sittingOut')}
        </span>
      ) : null}

      <SeatMarks marks={marks} />
      {host ? (
        <IconButton
          icon="x"
          label={t('lobby.kick', { name: seat.name })}
          variant="danger"
          size="sm"
          className="absolute top-1 left-1 opacity-0 transition-opacity focus-visible:opacity-100 group-hover/seat:opacity-100 phone:opacity-100"
          onClick={() => host.onKick(seat.seat)}
        />
      ) : null}
    </Tile>
  );
}

export function EmptySeatCard({ number }: { number: number }) {
  const { t } = useTranslation();

  return (
    <Tile empty>
      <span className="flex size-13 shrink-0 items-center justify-center">
        <Icon name="user" size={26} />
      </span>
      <Name>{t('lobby.emptySeat', { seat: number })}</Name>
      <span className="h-7 w-full" />
    </Tile>
  );
}
