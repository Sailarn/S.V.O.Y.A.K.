import { useState } from 'react';
import { useRoom } from '@/state/room';

/** The host's reason for the scores being typed over, kept whichever comes first: typed before
 *  a number it goes with it; typed after, `explain` puts it on the numbers that have none. */
export function useScoreReason() {
  const explainScores = useRoom((state) => state.explainScores);
  const [reason, setReason] = useState('');
  const [unexplained, setUnexplained] = useState<number[]>([]);

  const scoreSet = (seat: number) => {
    if (reason.trim() === '') setUnexplained((seats) => [...new Set([...seats, seat])]);
  };
  const explain = () => {
    const said = reason.trim();
    if (said === '' || unexplained.length === 0) return;
    explainScores(unexplained, said);
    setUnexplained([]);
  };

  return { reason, setReason, scoreSet, explain };
}
