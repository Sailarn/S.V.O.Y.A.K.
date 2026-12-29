/** The reporter, on its way or here; null in a build that reports nowhere. */
let reporter: Promise<typeof import('@sentry/browser')> | null = null;

/** Errors on this screen go to Sentry (D-168), when the build was given where: errors only,
 *  nothing about who is playing. Loaded after the app is up, so the game never waits on it. */
export function startErrorReports(app: 'client' | 'admin'): void {
  const dsn = import.meta.env.VITE_SENTRY_DSN;
  if (!dsn) return;
  const release = import.meta.env.VITE_RELEASE;
  reporter = import('@sentry/browser').then((Sentry) => {
    Sentry.init({
      dsn,
      ...(release ? { release } : {}),
      environment: 'production',
      dataCollection: { userInfo: false },
      initialScope: { tags: { app } },
    });
    return Sentry;
  });
  reporter.catch(() => undefined);
}

/** Reports an error the app has dealt with itself, which the browser never hears of. One from
 *  before the reporter has loaded waits for it. */
export function reportError(error: unknown): void {
  void reporter?.then((Sentry) => Sentry.captureException(error)).catch(() => undefined);
}
