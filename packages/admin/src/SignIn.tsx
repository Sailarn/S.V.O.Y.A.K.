import { type FormEvent, useState } from 'react';
import { admin, SignInRefused } from '@/api';

const REFUSALS: Record<string, string> = {
  wrong: 'That is not it.',
  tooMany: 'Too many tries. Wait a while and try again.',
};

const FIELD =
  'w-full rounded-lg border border-line bg-room/60 px-3 py-2.5 font-mono text-fg outline-none transition focus:border-amber';

/** The owner's username and password (D-165). */
export function SignIn({ onSignedIn }: { onSignedIn: () => void }) {
  const [user, setUser] = useState('');
  const [password, setPassword] = useState('');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setProblem('');
    try {
      await admin.login(user, password);
      onSignedIn();
    } catch (error) {
      setProblem(
        error instanceof SignInRefused
          ? (REFUSALS[error.why] ?? 'Something went wrong.')
          : 'The server did not answer.',
      );
      setPassword('');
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
        {problem ? <p className="mt-3 text-sm text-onair">{problem}</p> : null}
        <button
          type="submit"
          disabled={busy || !user || !password}
          className="mt-6 w-full rounded-lg bg-amber py-2.5 font-display text-sm font-bold text-room transition hover:brightness-110 disabled:opacity-40"
        >
          Sign in
        </button>
      </form>
    </main>
  );
}
