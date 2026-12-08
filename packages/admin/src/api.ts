import {
  ADMIN_API_PATH,
  AdminEndpoint,
  type AdminGameDetail,
  type AdminGames,
  type HistoryRange,
  type MonthSummary,
  type PeriodSummary,
  type Sample,
  type ServiceMode,
  type ServiceState,
  type SigameStats,
  type Snapshot,
} from '@svoyak/protocol';

/** The session ran out or was never there: the app goes back to the sign-in. */
export class SignedOut extends Error {}

/** What the server said about a sign-in that didn't work. */
export class SignInRefused extends Error {
  constructor(readonly why: string) {
    super(why);
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${ADMIN_API_PATH}/${path}`, {
    ...init,
    headers: { 'content-type': 'application/json' },
    credentials: 'same-origin',
  });
  if (response.status === 401 && path !== AdminEndpoint.login) {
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

const gamePath = (roomId: string) => `${AdminEndpoint.games}/${roomId}`;

export const admin = {
  me: () => call<{ signedIn: boolean }>(AdminEndpoint.me),
  login: (user: string, password: string) => post<void>(AdminEndpoint.login, { user, password }),
  logout: () => post<void>(AdminEndpoint.logout),
  overview: () => call<Snapshot>(AdminEndpoint.overview),
  history: (range: HistoryRange) =>
    call<{ samples: Sample[] }>(`${AdminEndpoint.history}?range=${range}`),
  summary: (range: HistoryRange) => call<PeriodSummary>(`${AdminEndpoint.summary}?range=${range}`),
  games: () => call<AdminGames>(AdminEndpoint.games),
  game: (roomId: string) => call<AdminGameDetail>(gamePath(roomId)),
  close: (roomId: string) => post<{ closed: number }>(`${gamePath(roomId)}/close`),
  /** A game's whole log, as its lines of JSON (D-207). */
  log: async (roomId: string): Promise<string> => {
    const response = await fetch(`${ADMIN_API_PATH}/${gamePath(roomId)}/log`, {
      credentials: 'same-origin',
    });
    if (response.status === 401) throw new SignedOut();
    if (!response.ok) throw new SignInRefused(String(response.status));
    return response.text();
  },
  closeEmpty: () => post<{ closed: number }>(AdminEndpoint.closeEmpty),
  setMode: (mode: ServiceMode) => post<ServiceState>(AdminEndpoint.control, { mode }),
  months: () => call<MonthSummary[]>(AdminEndpoint.months),
  sigame: () => call<SigameStats>(AdminEndpoint.sigame),
  setBrake: (gb: number) => post<{ brakeGb: number }>(AdminEndpoint.brake, { gb }),
};

/** Where the browser downloads the history as CSV; the session cookie goes along. */
export const exportLinks = {
  samples: (range: HistoryRange) =>
    `${ADMIN_API_PATH}/${AdminEndpoint.exportSamples}?range=${range}`,
  games: `${ADMIN_API_PATH}/${AdminEndpoint.exportGames}`,
  /** A game's whole log, as a file (D-207). */
  gameLog: (roomId: string) => `${ADMIN_API_PATH}/${gamePath(roomId)}/log?download=1`,
};
