/** How far each seat has loaded the round's media (D-134), as the room last said. */
export interface SeatPreloads {
  roundIndex: number;
  bySeat: Record<number, number>;
}

/** The seats' progress with one more report taken in: a report on a new round starts the
 *  list over. */
export function seatPreloadAfter(
  previous: SeatPreloads | null,
  report: { seat: number; roundIndex: number; percent: number },
): SeatPreloads {
  const bySeat = previous?.roundIndex === report.roundIndex ? previous.bySeat : {};
  return { roundIndex: report.roundIndex, bySeat: { ...bySeat, [report.seat]: report.percent } };
}
