import type { SeatView } from '@svoyak/protocol';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Avatar } from '@/components/core/Avatar';
import { Icon } from '@/components/core/Icon';
import { IconButton } from '@/components/core/IconButton';
import { cn } from '@/lib/cn';
import { AnswerChip } from '@/screens/game/AnswerChip';
import { ScoreInput } from '@/screens/game/ScoreInput';
import type { SeatAnswer } from '@/screens/game/seatAnswers';

/** Every seat is the same box whether somebody sits in it or not: the strip is a row of
 *  places, and a free one must not be a smaller, quieter thing than a taken one. */
function Tile({ empty = false, children }: { empty?: boolean; children: ReactNode }) {
  return (
    <div
      className={cn(
        'relative flex h-full min-h-32 min-w-0 flex-col items-center gap-1 overflow-hidden rounded-md px-1 pt-4 pb-2',
        empty
          ? 'border border-dashed border-line bg-surface-1/40 text-fg-muted'
          : 'border border-line bg-(image:--player-bg) shadow-2',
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

/** What only the host can do from the strip: send somebody out, and — while correcting
 *  scores — type a seat's score over. */
export interface SeatHostActions {
  onKick: (seat: number) => void;
  onScore?: (seat: number, score: number) => void;
}

function Seat({
  seat,
  mine,
  picking,
  host,
  answer,
  sittingOut = false,
}: {
  seat: SeatView;
  mine: boolean;
  picking: boolean;
  host?: SeatHostActions;
  /** Its answer to the open question, as far as this viewer may see it (D-72). */
  answer?: SeatAnswer;
  /** The final is on and this seat is not in it (D-73): still here, greyed and labelled. */
  sittingOut?: boolean;
}) {
  const { t } = useTranslation();

  return (
    <Tile>
      <span className={cn('w-13 shrink-0', (seat.away || sittingOut) && 'opacity-50')}>
        <Avatar src={seat.pic} alt={seat.name} size="fluid" {...(mine ? { tone: 'you' } : {})} />
      </span>
      <Name mine={mine}>{seat.name}</Name>
      {seat.boundName ? (
        <span className="w-full truncate text-center text-2xs text-fg-muted line-through">
          {seat.boundName}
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
      {sittingOut ? (
        <span className="w-full truncate text-center text-2xs text-fg-muted">
          {t('board.final.sittingOut')}
        </span>
      ) : null}

      {/* Ready and picking are the same kind of mark — a small badge on the seat, not a
          line of text elsewhere — so both live in one group, in the same corner. */}
      {picking || seat.ready ? (
        <div className="absolute top-1 right-1 flex gap-1">
          {picking ? (
            <span
              title={t('board.picks', { name: seat.name })}
              className="flex size-3.5 items-center justify-center rounded-full bg-gold-400 text-ink-1000"
            >
              <Icon name="hand" size={9} />
            </span>
          ) : null}
          {seat.ready ? (
            <span
              title={t('lobby.isReady')}
              className="flex size-3.5 items-center justify-center rounded-full bg-green-400 text-ink-1000"
            >
              <Icon name="check" size={10} />
            </span>
          ) : null}
        </div>
      ) : null}
      {seat.away ? (
        <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 bg-ink-600 py-0.5 text-2xs font-bold text-ink-100">
          <Icon name="wifi-off" size={11} />
          {t('lobby.away')}
        </span>
      ) : null}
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

function EmptySeat({ number }: { number: number }) {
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

/** Everyone at the table, always in a row: a phone shows the same seats as a big screen,
 *  only smaller, and scrolls sideways rather than dropping anybody. */
export function PlayersStrip({
  seats,
  seatCount,
  mySeat,
  pickerSeat = null,
  host,
  answers = {},
  finalists = null,
}: {
  seats: SeatView[];
  seatCount: number;
  mySeat: number | null;
  /** Whose turn it is to choose the next question. Shown as a mark on their seat, not as
   *  a line of text elsewhere. */
  pickerSeat?: number | null;
  /** Present on the host's own screen only. */
  host?: SeatHostActions;
  /** Each seat's answer to the open question, as far as this viewer may see it. */
  answers?: Record<number, SeatAnswer>;
  /** Who plays the final while it is on; null the rest of the game. */
  finalists?: number[] | null;
}) {
  const taken = new Map(seats.map((seat) => [seat.seat, seat]));
  const all = Array.from({ length: seatCount }, (_, index) => index + 1);

  return (
    <div className="flex min-h-33 min-w-0 shrink-0 items-stretch gap-2 phone:overflow-x-auto phone:pb-0.5">
      {all.map((number) => {
        const seat = taken.get(number);
        return (
          <div
            key={number}
            className="group/seat min-w-0 flex-1 desk:max-w-62 phone:max-w-[86px] phone:flex-none phone:basis-[86px]"
          >
            {seat ? (
              <Seat
                seat={seat}
                mine={seat.seat === mySeat}
                picking={seat.seat === pickerSeat}
                {...(host ? { host } : {})}
                {...(answers[seat.seat] ? { answer: answers[seat.seat] } : {})}
                sittingOut={finalists !== null && !finalists.includes(seat.seat)}
              />
            ) : (
              <EmptySeat number={number} />
            )}
          </div>
        );
      })}
    </div>
  );
}
