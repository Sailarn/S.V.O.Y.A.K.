import type { SeatView } from '@svoyak/protocol';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Avatar } from '@/components/core/Avatar';
import { Icon } from '@/components/core/Icon';
import { IconButton } from '@/components/core/IconButton';
import { cn } from '@/lib/cn';
import { AnswerChip } from '@/screens/game/AnswerChip';
import type { StageClock } from '@/screens/game/activeTimer';
import { AnsweringRing, AppealRing, PickRing } from '@/screens/game/PickRing';
import { ScoreInput } from '@/screens/game/ScoreInput';
import { type SeatMark, SeatMarks } from '@/screens/game/SeatMarks';
import type { SeatAnswer } from '@/screens/game/seatAnswers';

/** Every seat is the same box whether somebody sits in it or not: the strip is a row of
 *  places, and a free one must not be a smaller, quieter thing than a taken one. */
/** How a seat's player stands right now (D-195): not in the game — dropped, or in another
 *  app — in a dark red that outranks the rest; passed on the open question, greyed. */
type TileState = 'gone' | 'passed' | null;

const TILE_STATES: Record<NonNullable<TileState>, string> = {
  gone: 'border-[#F2445C59] opacity-80 after:pointer-events-none after:absolute after:inset-0 after:bg-[#F2445C24]',
  passed: 'opacity-60 grayscale',
};

function Tile({
  empty = false,
  state = null,
  children,
}: {
  empty?: boolean;
  state?: TileState;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        'relative flex h-full min-h-32 min-w-0 flex-col items-center gap-1 overflow-hidden rounded-md px-1 pt-4 pb-2',
        empty
          ? 'border border-dashed border-line bg-surface-1/40 text-fg-muted'
          : 'border border-line bg-(image:--player-bg) shadow-2',
        state && TILE_STATES[state],
      )}
    >
      {children}
    </div>
  );
}

/** Name and score keep their own fixed heights, so a two-line nickname and a one-line
 *  nickname produce seats of exactly the same size. */
function Name({ children, mine = false }: { children: ReactNode; mine?: boolean }) {
  return (
    <span
      className={cn(
        'flex h-9 w-full items-center justify-center overflow-hidden text-center',
        'text-sm/[1.1] font-bold break-words [text-shadow:0_1px_2px_#05070BCC]',
        mine && 'text-accent',
      )}
    >
      <span className="line-clamp-2">{children}</span>
    </span>
  );
}

function Score({ value }: { value: number }) {
  return (
    <span className="flex h-7 w-full items-center justify-center rounded-[5px] border-2 border-(--player-sum-border) bg-(--player-sum-bg) font-mono text-md font-bold tabular-nums">
      {value}
    </span>
  );
}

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
  picking,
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
  /** Whose turn it is to choose the next question. */
  picking: boolean;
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
    ...(picking ? [{ icon: 'hand', tone: 'picking', label: t('seat.picking') } as const] : []),
    ...(seat.ready ? [{ icon: 'check', tone: 'ready', label: t('seat.ready') } as const] : []),
    ...(seat.away ? [{ icon: 'wifi-off', tone: 'away', label: t('seat.away') } as const] : []),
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
        <Avatar src={seat.pic} alt={seat.name} size="fluid" {...(mine ? { tone: 'you' } : {})} />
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
      {answer ? <AnswerChip answer={answer} /> : null}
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
