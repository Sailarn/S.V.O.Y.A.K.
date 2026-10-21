import type { AdminGameDetail, AdminGames, HistoryRange, Sample, Snapshot } from '@svoyak/protocol';

const API = '/api/admin';

/** The session ran out or was never there: the app goes back to the sign-in. */
export class SignedOut extends Error {}

/** What the server said about a sign-in that didn't work. */
export class SignInRefused extends Error {
  constructor(readonly why: string) {
    super(why);
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API}/${path}`, {
    ...init,
    headers: { 'content-type': 'application/json' },
    credentials: 'same-origin',
  });
  if (response.status === 401 && !path.startsWith('login') && !path.startsWith('verify')) {
    throw new SignedOut();
  }
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as { error?: string };
    throw new SignInRefused(body.error ?? String(response.status));
  }
  return response.status === 204 ? (undefined as T) : ((await response.json()) as T);
}

function post<T>(path: string, body: unknown = {}): Promise<T> {
  return call<T>(path, { method: 'POST', body: JSON.stringify(body) });
}

export const admin = {
  me: () => call<{ signedIn: boolean }>('me'),
  login: (user: string, password: string) =>
    post<{ challenge: string }>('login', { user, password }),
  verify: (challenge: string, code: string) => post<void>('verify', { challenge, code }),
  logout: () => post<void>('logout'),
  overview: () => call<Snapshot>('overview'),
  history: (range: HistoryRange) => call<{ samples: Sample[] }>(`history?range=${range}`),
  games: () => call<AdminGames>('games'),
  game: (roomId: string) => call<AdminGameDetail>(`games/${roomId}`),
  close: (roomId: string) => post<{ closed: number }>(`games/${roomId}/close`),
  closeEmpty: () => post<{ closed: number }>('games/close-empty'),
};
