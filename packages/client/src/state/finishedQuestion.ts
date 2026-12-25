import type { FinishedQuestion } from '@svoyak/protocol';
import { create } from 'zustand';
import { connection } from '@/net/connection';

/** A question that is over, being looked at on this screen alone (D-240). */
interface FinishedLook {
  /** Its heading in the feed; null with nothing looked at. */
  heading: string | null;
  /** The question once it has come; `gone` when it can no longer be looked at. */
  question: FinishedQuestion | 'gone' | null;
  open: (heading: string) => void;
  close: () => void;
}

export const useFinishedQuestion = create<FinishedLook>((set) => ({
  heading: null,
  question: null,
  open: (heading) => {
    set({ heading, question: null });
    connection.send({ t: 'open_finished', heading });
  },
  close: () => set({ heading: null, question: null }),
}));

connection.onMessage((message) => {
  if (message.t !== 'finished_opened') return;
  // Closed, or another asked for, before this one came.
  if (useFinishedQuestion.getState().heading !== message.heading) return;
  useFinishedQuestion.setState({ question: message.question ?? 'gone' });
});
