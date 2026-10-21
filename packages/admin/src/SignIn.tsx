import { type FormEvent, useState } from 'react';
import { admin, SignInRefused } from '@/api';

const REFUSALS: Record<string, string> = {
  wrong: 'That is not it.',
  tooMany: 'Too many tries from here. Wait 15 minutes.',
  unsent: 'Telegram could not be reached, so no code was sent. Try again.',
};

function refusalOf(error: unknown): string {
  return error instanceof SignInRefused
    ? (REFUSALS[error.why] ?? 'Something went wrong.')
    : 'The server did not answer.';
}

const FIELD =
  'w-full rounded-lg border border-line bg-room/60 px-3 py-2.5 font-mono text-fg outline-none transition focus:border-amber';

/** Two steps (D-165): the password, then the code the server's bot sends to Telegram. */
export function SignIn({ onSignedIn }: { onSignedIn: () => void }) {
  const [user, setUser] = useState('');
  const [password, setPassword] = useState('');
  const [challenge, setChallenge] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setProblem('');
    try {
      if (challenge === null) {
        setChallenge((await admin.login(user, password)).challenge);
        setPassword('');
      } else {
        await admin.verify(challenge, code);
        onSignedIn();
      }
    } catch (error) {
      setProblem(challenge === null ? refusalOf(error) : 'That code is not it, or it ran out.');
      if (challenge !== null) setCode('');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center px-4">
      <form
        onSubmit={submit}
        className="rise w-full max-w-sm rounded-2xl border border-line bg-panel/90 p-7 shadow-2xl shadow-black/40"
      >
        <div className="mb-6 flex items-center gap-3">
          <span className="tally h-2.5 w-2.5 rounded-full bg-onair" />
          <span className="font-mono text-xs tracking-[0.3em] text-muted">CONTROL ROOM</span>
        </div>
        <h1 className="mb-6 font-display text-2xl font-bold tracking-tight text-amber">
          S.V.O.Y.A.K.
        </h1>
        {challenge === null ? (
          <div className="flex flex-col gap-3">
            <input
              className={FIELD}
              placeholder="username"
              autoComplete="username"
              value={user}
              onChange={(event) => setUser(event.target.value)}
            />
            <input
              className={FIELD}
              type="password"
              placeholder="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <p className="text-sm text-muted">A code is on its way to your Telegram.</p>
            <input
              className={`${FIELD} text-center text-2xl tracking-[0.5em]`}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="······"
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))}
              // biome-ignore lint/a11y/noAutofocus: the one field on the step, just revealed
              autoFocus
            />
          </div>
        )}
        {problem ? <p className="mt-3 text-sm text-onair">{problem}</p> : null}
        <button
          type="submit"
          disabled={busy || (challenge === null ? !user || !password : code.length !== 6)}
          className="mt-6 w-full rounded-lg bg-amber py-2.5 font-display text-sm font-bold text-room transition hover:brightness-110 disabled:opacity-40"
        >
          {challenge === null ? 'Continue' : 'Sign in'}
        </button>
      </form>
    </main>
  );
}
