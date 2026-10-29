/** What one module's frame may send the game page. Its messages ride the screen's own
 *  socket, which the server lets carry 30 a second (`SVOYAK_MESSAGES_PER_SECOND`, D-163): a
 *  module never spends more than two thirds of it, so the player's own buzz always gets
 *  through. */
export const FRAME_BUDGET = { burst: 20, perSecond: 20 };

/** One sender's allowance, refilled as time passes: true while a message is within it. */
export function messageBudget(
  budget: { burst: number; perSecond: number },
  now: () => number = Date.now,
): () => boolean {
  let tokens = budget.burst;
  let filledAt = now();
  return () => {
    const current = now();
    tokens = Math.min(budget.burst, tokens + ((current - filledAt) / 1000) * budget.perSecond);
    filledAt = current;
    if (tokens < 1) return false;
    tokens -= 1;
    return true;
  };
}
