import { randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { RateLimit } from '../limits/rateLimit.ts';
import { passwordMatches } from './password.ts';
import { openSession } from './sessions.ts';
import { tellOwner } from './telegram.ts';

/** How long a code from Telegram can be used, and how many guesses it gets (D-165). */
const CODE_TTL_MS = 5 * 60 * 1000;
const CODE_GUESSES = 5;
const CODE_DIGITS = 6;
const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;

interface Challenge {
  code: string;
  expiresAt: number;
  guesses: number;
}

const challenges = new Map<string, Challenge>();
/** Sign-in attempts from one address — a password can't be guessed at speed. */
const attempts = new RateLimit('SVOYAK_ADMIN_LOGINS_PER_15_MIN', FIFTEEN_MINUTES_MS);

export type LoginStart =
  | { ok: true; challenge: string }
  | { ok: false; why: 'tooMany' | 'wrong' | 'unsent' };

function sameText(given: string, expected: string): boolean {
  const left = Buffer.from(given);
  const right = Buffer.from(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}

/** The first step: the username and password. Right, and the owner's Telegram gets a code;
 *  the browser gets the id of the challenge to answer with it. Wrong is only ever "wrong" —
 *  never which of the two. */
export async function startLogin(
  login: { user: string; password: string; address: string },
  send: (text: string) => Promise<boolean> = tellOwner,
  now = Date.now(),
): Promise<LoginStart> {
  if (!attempts.take(login.address, now)) return { ok: false, why: 'tooMany' };
  const userRight = sameText(login.user, process.env.SVOYAK_ADMIN_USER ?? '');
  const passwordRight = passwordMatches(login.password, process.env.SVOYAK_ADMIN_PASSWORD_HASH);
  if (!userRight || !passwordRight || !process.env.SVOYAK_ADMIN_USER) {
    return { ok: false, why: 'wrong' };
  }

  const code = String(randomInt(0, 10 ** CODE_DIGITS)).padStart(CODE_DIGITS, '0');
  const sent = await send(
    `S.V.O.Y.A.K admin sign-in code: ${code}\nValid 5 minutes. Not you? Your password is known — change it.`,
  );
  if (!sent) return { ok: false, why: 'unsent' };

  for (const [id, old] of challenges) if (old.expiresAt <= now) challenges.delete(id);
  const challenge = randomBytes(16).toString('hex');
  challenges.set(challenge, { code, expiresAt: now + CODE_TTL_MS, guesses: 0 });
  return { ok: true, challenge };
}

/** The second step: the code from Telegram. Right, and a session is opened; a code is good
 *  once, for five minutes, and five wrong guesses throw it away. */
export function finishLogin(challengeId: string, code: string, now = Date.now()): string | null {
  const challenge = challenges.get(challengeId);
  if (!challenge || challenge.expiresAt <= now) {
    challenges.delete(challengeId);
    return null;
  }
  challenge.guesses += 1;
  if (!sameText(code.trim(), challenge.code)) {
    if (challenge.guesses >= CODE_GUESSES) challenges.delete(challengeId);
    return null;
  }
  challenges.delete(challengeId);
  return openSession(now);
}
