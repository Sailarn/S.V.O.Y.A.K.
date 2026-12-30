import type { PointSpot } from '@svoyak/protocol';
import { type QuestionSettings, withPointAnswer } from '@svoyak/siq/document';
import { useState } from 'react';
import { largestTolerance, rightRing } from '@/screens/editor/pointSpot';
import type { QuestionChange } from '@/screens/editor/questionChange';
import type { PointRing } from '@/screens/game/PointMarks';

/** A point question's right spot while it is edited. */
export interface SpotEditing {
  /** The spot and its circle as they stand, the size under the finger included. */
  ring: PointRing;
  /** The largest tolerance to offer: its circle still fits the picture. */
  largest: number;
  /** The picture's width to its height, known once it has loaded. */
  onShape: (shape: number) => void;
  place: (spot: PointSpot) => void;
  resize: (tolerance: number) => void;
  /** The size while it is dragged: shown, and written only when it is let go, so one drag is
   *  one step to undo. */
  dragSize: (tolerance: number) => void;
  dropSize: () => void;
}

export function useSpotEditing(settings: QuestionSettings, change: QuestionChange): SpotEditing {
  const [shape, setShape] = useState<number | null>(null);
  const [dragged, setDragged] = useState<number | null>(null);
  const written = rightRing(settings);
  const largest = largestTolerance(shape, written);
  const write = ({ x, y, tolerance }: PointSpot & { tolerance: number }) =>
    change((question) => withPointAnswer(question, x, y, tolerance));
  const resize = (tolerance: number) => write({ ...written, tolerance });

  return {
    ring: dragged === null ? written : { ...written, tolerance: dragged },
    largest,
    onShape: setShape,
    place: ({ x, y }) => write({ x, y, tolerance: written.tolerance }),
    resize,
    dragSize: setDragged,
    dropSize: () => {
      if (dragged === null) return;
      if (dragged !== written.tolerance) resize(dragged);
      setDragged(null);
    },
  };
}
