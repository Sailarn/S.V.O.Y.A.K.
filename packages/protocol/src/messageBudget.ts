/** What one socket may send the server: a burst of `burst` at once — a table's busiest
 *  moment is a handful, a client catching up a few dozen — and `perSecond` after that, for as
 *  long as it likes. A flood is somebody's loop: what passes the budget is dropped before
 *  anything reads it. */
export const SOCKET_BUDGET = { burst: 300, perSecond: 100 };
/** What one module's frame may send the game page — tighter than the socket's, so a module
 *  can never spend its screen's share of the server's. */
export const FRAME_BUDGET = { burst: 60, perSecond: 30 };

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
