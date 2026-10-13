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

/** What this screen last told a room about its own preload. */
export interface PreloadReport {
  roomId: string;
  roundIndex: number;
  percent: number;
  failed: number;
}

/** The report to say again on getting back into a room: the last one, when it was about this
 *  room and the round being played — one made while the connection was down never reached
 *  anybody. */
export function reportToRepeat(
  last: PreloadReport | null,
  at: { roomId: string; roundIndex: number | undefined },
): PreloadReport | null {
  return last?.roomId === at.roomId && last.roundIndex === at.roundIndex ? last : null;
}
