import type { FeedEntry, FeedEvent } from '@svoyak/protocol';

/** How an event stands out in the chat (D-229): points won or lost, a new stretch of the game
 *  drawn as a line across, something to look into, an appeal, or nothing special. */
export type LineTone = 'up' | 'down' | 'divider' | 'attention' | 'appeal' | 'quiet';

const EVENT_TONES: Partial<Record<FeedEvent, LineTone>> = {
  started: 'divider',
  restarted: 'divider',
  roundStarted: 'divider',
  roundJumped: 'divider',
  paused: 'attention',
  autoPaused: 'attention',
  serverPaused: 'attention',
  away: 'attention',
  appealStarted: 'appeal',
  appealAccepted: 'up',
  appealRejected: 'down',
};

const OUTCOME_TONES = { right: 'up', wrong: 'down', pass: 'quiet' } as const;

function pointsTone(change: number): LineTone {
  if (change === 0) return 'quiet';
  return change > 0 ? 'up' : 'down';
}

export function lineTone({ event, detail }: Pick<FeedEntry, 'event' | 'detail'>): LineTone {
  switch (detail?.kind) {
    // A right or wrong answer is one even where it cost nothing.
    case 'verdict':
    case 'moduleJudged':
      return OUTCOME_TONES[detail.outcome];
    case 'moduleScore':
      return detail.outcome ? OUTCOME_TONES[detail.outcome] : pointsTone(detail.delta);
    case 'verdictChange':
      return pointsTone(detail.delta);
    case 'score':
      return pointsTone(detail.to - detail.from);
    case 'preload':
      return detail.failed > 0 ? 'attention' : 'quiet';
    default:
      return (event && EVENT_TONES[event]) ?? 'quiet';
  }
}
