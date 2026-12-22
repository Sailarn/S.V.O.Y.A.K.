/** One cell on the board, as everyone at the table sees it. The question's own content —
 *  its text, its media, its answer — is never in this view; it appears only once the cell
 *  is picked, which is a later engine step (`docs/12-question-engine.md`). */
export interface BoardQuestion {
  price: number;
  /** Off the board: answered, struck in a final, or taken off by the host. */
  played: boolean;
  /** Its answer was shown: played for real, not only taken off. What the end screen counts. */
  opened?: true;
}

export interface BoardTheme {
  name: string;
  /** The author's note on the theme, for the whole table. */
  comment?: string;
  /** Its questions open one after another, in the pack's order (D-128). */
  sequential?: true;
  questions: BoardQuestion[];
}

export interface BoardRound {
  name: string;
  kind: 'normal' | 'final';
  /** The author's note on the round, for the whole table. */
  comment?: string;
  themes: BoardTheme[];
}
