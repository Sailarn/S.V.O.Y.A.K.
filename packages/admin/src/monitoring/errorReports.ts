/** Errors on this screen go to Sentry (D-168), when the build was given where: errors only,
 *  nothing about who is playing. Loaded after the app is up, so the game never waits on it. */
export function startErrorReports(app: 'client' | 'admin'): void {
  const dsn = import.meta.env.VITE_SENTRY_DSN;
  if (!dsn) return;
  const release = import.meta.env.VITE_RELEASE;
  void import('@sentry/browser')
    .then((Sentry) =>
      Sentry.init({
        dsn,
        ...(release ? { release } : {}),
        environment: 'production',
        dataCollection: { userInfo: false },
        initialScope: { tags: { app } },
      }),
    )
    .catch(() => undefined);
}
