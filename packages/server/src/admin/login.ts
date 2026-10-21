import { timingSafeEqual } from 'node:crypto';
import { RateLimit } from '../limits/rateLimit.ts';
import { passwordMatches } from './password.ts';
import { openSession } from './sessions.ts';

const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
/** Every address together, so guessing spread over many machines is as slow as from one. */
const EVERYONE = 'everyone';

/** Sign-in attempts from one address, and failed ones from all of them (D-165). */
const attempts = new RateLimit('SVOYAK_ADMIN_LOGINS_PER_15_MIN', FIFTEEN_MINUTES_MS);
const failures = new RateLimit('SVOYAK_ADMIN_FAILURES_PER_HOUR', HOUR_MS);

export type Login = { ok: true; session: string } | { ok: false; why: 'tooMany' | 'wrong' };

function sameText(given: string, expected: string): boolean {
  const left = Buffer.from(given);
  const right = Buffer.from(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}

/** The owner's username and password (D-165). Right, and a session opens; wrong is only
 *  ever "wrong" — never which of the two. Both are checked every time, so how long the answer
 *  takes says nothing either. */
export function logIn(
  login: { user: string; password: string; address: string },
  now = Date.now(),
): Login {
  if (!attempts.take(login.address, now)) return { ok: false, why: 'tooMany' };
  if (!failures.has(EVERYONE, now)) return { ok: false, why: 'tooMany' };

  const owner = process.env.SVOYAK_ADMIN_USER ?? '';
  const userRight = sameText(login.user, owner);
  const passwordRight = passwordMatches(login.password, process.env.SVOYAK_ADMIN_PASSWORD_HASH);
  if (!owner || !userRight || !passwordRight) {
    failures.take(EVERYONE, now);
    return { ok: false, why: 'wrong' };
  }
  return { ok: true, session: openSession(now) };
}
