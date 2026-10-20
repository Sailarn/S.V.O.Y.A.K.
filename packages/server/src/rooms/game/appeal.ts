import {
  APPEAL_SECONDS,
  type Appealable,
  type AppealKind,
  appealTally,
  type FeedEntry,
  type OpenQuestion,
  type VerdictOutcome,
} from '@svoyak/protocol';

/** One verdict given on the open question, as the feed recorded it — what an appeal
 *  disputes and, accepted, changes (D-87, D-151). */
export interface VerdictLine {
  entryId: string;
  seat: number;
  outcome: VerdictOutcome;
  multiplier: number;
}

/** Questions answered by everyone at once: a verdict on one seat stands alone, so «Невірно»
 *  against it is not SIGame's to offer, and an accepted appeal undoes nobody else. */
const EVERYONE_ANSWERS: ReadonlySet<OpenQuestion['kind']> = new Set(['forAll', 'stakeAll']);

/** «Апеляція» needs somebody else to vote: alone, the appealer's word only ties the host's,
 *  and a tie keeps the verdict. */
const MINE_NEEDS_PLAYERS = 2;
/** «Невірно» needs a vote it can win: with three players or fewer, the host and the
 *  answer's owner already hold half (SIGame's `AppellationFailedTooFewPlayers`). */
const AGAINST_NEEDS_PLAYERS = 4;

/** The verdicts given on the open question, oldest first: the feed's verdict lines since it
 *  came up — only one question is ever open, so every one of them is its. */
export function verdictLinesOf(feed: FeedEntry[], open: OpenQuestion): VerdictLine[] {
  return feed.flatMap((entry) =>
    entry.at >= open.shownAt && entry.detail?.kind === 'verdict'
      ? [
          {
            entryId: entry.id,
            seat: entry.detail.seat,
            outcome: entry.detail.outcome,
            multiplier: entry.detail.multiplier,
          },
        ]
      : [],
  );
}

export interface AppealTable {
  /** The room plays with appeals (D-151). */
  on: boolean;
  /** Seated players who are connected — the ones who can appeal, and vote. */
  present: number[];
  /** Seats the host has taken the right from. */
  barred: number[];
  lines: VerdictLine[];
}

/** Who may appeal right now (D-151): only once the answer is shown and while no other
 *  appeal runs; each seat once per question, and only a seat present and not barred — and
 *  only at a table big enough to win the vote. «Апеляція» is for a seat judged wrong on this
 *  question; «Невірно» against its right answer, by anybody else, when one seat answered. */
export function appealOptions(open: OpenQuestion, table: AppealTable): Appealable {
  const none = { mine: [], against: [] };
  if (!table.on || !open.reveal || open.appeal) return none;

  const mayAppeal = (seat: number) =>
    table.present.includes(seat) &&
    !table.barred.includes(seat) &&
    !(open.appealed ?? []).includes(seat);
  const mineOpen = table.present.length >= MINE_NEEDS_PLAYERS;
  const mine = mineOpen
    ? [
        ...new Set(table.lines.filter((line) => line.outcome === 'wrong').map((line) => line.seat)),
      ].filter(mayAppeal)
    : [];
  const right = table.lines.filter((line) => line.outcome === 'right');
  const againstOpen =
    !EVERYONE_ANSWERS.has(open.kind) &&
    right.length === 1 &&
    table.present.length >= AGAINST_NEEDS_PLAYERS;
  const against = againstOpen
    ? table.present.filter((seat) => seat !== right[0]?.seat && mayAppeal(seat))
    : [];
  return { mine, against };
}

/** Opens the vote on an appeal (D-151): the game holds still at the shown answer until it is
 *  settled. Refuses a seat that may not appeal this way now. */
export function startAppeal(
  open: OpenQuestion,
  table: AppealTable,
  appeal: { kind: AppealKind; by: number; now: number },
): boolean {
  if (!appealOptions(open, table)[appeal.kind].includes(appeal.by)) return false;
  const about =
    appeal.kind === 'mine' ? appeal.by : table.lines.find((line) => line.outcome === 'right')?.seat;
  if (about === undefined) return false;

  open.appealed = [...(open.appealed ?? []), appeal.by];
  open.appeal = {
    kind: appeal.kind,
    by: appeal.by,
    about,
    answer: open.answers[about] ?? null,
    voters: table.present.filter((seat) => seat !== appeal.by && seat !== about),
    votes: {},
    // The host stands by the verdict, the answer's owner by the answer, and an appealer
    // against it says it was wrong: «Апеляція» starts one each way (the owner appeals the
    // host's "wrong"), «Невірно» two for right (host and owner) to one.
    fixed: appeal.kind === 'mine' ? { right: 1, wrong: 1 } : { right: 2, wrong: 1 },
    deadline: appeal.now + APPEAL_SECONDS * 1000,
  };
  return true;
}

/** A voter's word on the disputed answer. Once each; refused for anyone not asked. */
export function voteAppeal(open: OpenQuestion, vote: { seat: number; right: boolean }): boolean {
  const appeal = open.appeal;
  if (!appeal?.voters.includes(vote.seat) || appeal.votes[vote.seat] !== undefined) return false;
  appeal.votes[vote.seat] = vote.right;
  return true;
}

/** Where the vote stands: `accepted` or `rejected` once it is decided — a strict majority of
 *  everyone with a say, or, once everyone asked has voted or the time is up, whichever side
 *  has more, a tie keeping the verdict (SIGame's) — and null while it is still open. */
export function appealOutcome(open: OpenQuestion, now: number): 'accepted' | 'rejected' | null {
  const appeal = open.appeal;
  if (!appeal) return null;

  const { right, wrong } = appealTally(appeal);
  const total = appeal.fixed.right + appeal.fixed.wrong + appeal.voters.length;
  // `mine` wins when the answer is held right; `against` when it is held wrong.
  const [forIt, againstIt] = appeal.kind === 'mine' ? [right, wrong] : [wrong, right];
  if (forIt * 2 > total) return 'accepted';
  if (againstIt * 2 > total) return 'rejected';
  const everyoneVoted = Object.keys(appeal.votes).length === appeal.voters.length;
  const finished = everyoneVoted || now >= appeal.deadline;
  if (!finished) return null;
  return forIt > againstIt ? 'accepted' : 'rejected';
}

/** The verdict changes an accepted appeal makes, line by line (SIGame's
 *  `UpdatePlayersSumsAfterAppellation`): `mine` makes the appealer's wrong answer right — and,
 *  when one seat answered at a time, undoes whoever answered after them, who would never have
 *  had the floor; `against` makes the right answer wrong. */
export function appealChanges(
  open: OpenQuestion,
  lines: VerdictLine[],
): { line: VerdictLine; outcome: VerdictOutcome }[] {
  const appeal = open.appeal;
  if (!appeal) return [];

  if (appeal.kind === 'against') {
    const right = lines.find((line) => line.seat === appeal.about && line.outcome === 'right');
    return right ? [{ line: right, outcome: 'wrong' }] : [];
  }
  const index = lines.findLastIndex(
    (line) => line.seat === appeal.about && line.outcome === 'wrong',
  );
  const disputed = lines[index];
  if (!disputed) return [];
  const later = EVERYONE_ANSWERS.has(open.kind)
    ? []
    : lines
        .slice(index + 1)
        .filter((line) => line.outcome !== 'pass')
        .map((line) => ({ line, outcome: 'pass' as const }));
  return [{ line: disputed, outcome: 'right' }, ...later];
}
