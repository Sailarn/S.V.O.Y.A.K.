import type { SeatView } from '@svoyak/protocol';
import type { StageClock } from '@/screens/game/activeTimer';
import { EmptySeatCard, SeatCard, type SeatHostActions } from '@/screens/game/SeatCard';
import type { SeatAnswer } from '@/screens/game/seatAnswers';
import type { Turn } from '@/screens/game/turnNow';

/** Everyone at the table, always in a row: a phone shows the same seats as a big screen,
 *  only smaller, and scrolls sideways rather than dropping anybody. */
export function PlayersStrip({
  seats,
  leftSeats = [],
  seatCount,
  mySeat,
  turn = null,
  pickClock,
  host,
  answers = {},
  finalists = null,
  passed = [],
  answeringSeat = null,
  appealingSeat = null,
  loading = {},
}: {
  seats: SeatView[];
  /** Who was in the seats people have left (D-233): shown like somebody away. */
  leftSeats?: SeatView[];
  seatCount: number;
  mySeat: number | null;
  /** Whose turn it is, and to do what: their seats carry the mark, and the pick clock while
   *  the board waits on them. */
  turn?: Turn | null;
  /** The picker's clock while the board waits on them (D-75). */
  pickClock?: StageClock;
  /** Present on the host's own screen only. */
  host?: SeatHostActions;
  /** Each seat's answer to the open question, as far as this viewer may see it. */
  answers?: Record<number, SeatAnswer>;
  /** Who plays the final while it is on; null the rest of the game. */
  finalists?: number[] | null;
  /** Seats that passed on the open question (D-82). */
  passed?: number[];
  /** Who holds the floor on the open question, if anybody. */
  answeringSeat?: number | null;
  /** Who is appealing a verdict on it, if anybody (D-151). */
  appealingSeat?: number | null;
  /** How far each seat has loaded the round's media, in percent (D-134). */
  loading?: Record<number, number>;
}) {
  const taken = new Map([...leftSeats, ...seats].map((seat) => [seat.seat, seat]));
  const all = Array.from({ length: seatCount }, (_, index) => index + 1);

  return (
    <div className="flex min-h-33 min-w-0 shrink-0 items-stretch gap-2 phone:overflow-x-auto phone:pb-0.5">
      {all.map((number) => {
        const seat = taken.get(number);
        const onTurn = turn?.seats.includes(number) ? turn.action : undefined;
        return (
          <div
            key={number}
            className="group/seat min-w-0 flex-1 desk:max-w-62 phone:max-w-[86px] phone:flex-none phone:basis-[86px]"
          >
            {seat ? (
              <SeatCard
                seat={seat}
                mine={seat.seat === mySeat}
                left={leftSeats.includes(seat)}
                {...(onTurn ? { turn: onTurn } : {})}
                {...(pickClock && onTurn === 'pick' ? { pickClock } : {})}
                {...(host ? { host } : {})}
                {...(answers[seat.seat] ? { answer: answers[seat.seat] } : {})}
                sittingOut={finalists !== null && !finalists.includes(seat.seat)}
                passed={passed.includes(seat.seat)}
                answering={seat.seat === answeringSeat}
                appealing={seat.seat === appealingSeat}
                {...(loading[seat.seat] === undefined ? {} : { loading: loading[seat.seat] })}
              />
            ) : (
              <EmptySeatCard number={number} />
            )}
          </div>
        );
      })}
    </div>
  );
}
