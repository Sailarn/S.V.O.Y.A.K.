import * as Sentry from '@sentry/node';
import { runningRelease } from './release.ts';

/** The process's own last-resort handlers keep the server up (main.ts); Sentry's would end
 *  it on the first stray error. */
const EXITING_INTEGRATIONS = new Set(['OnUncaughtException', 'OnUnhandledRejection']);

/** Errors the server survived go to Sentry too (D-168), when `SVOYAK_SENTRY_DSN` is set:
 *  errors only — no tracing, no addresses, no names. */
export function startErrorReports(): void {
  const dsn = process.env.SVOYAK_SENTRY_DSN;
  if (!dsn) return;
  const release = runningRelease();
  Sentry.init({
    dsn,
    ...(release ? { release } : {}),
    environment: process.env.SVOYAK_ENVIRONMENT ?? 'production',
    dataCollection: { userInfo: false },
    integrations: (defaults) => defaults.filter((each) => !EXITING_INTEGRATIONS.has(each.name)),
    initialScope: { tags: { app: 'server' } },
  });
}

export function reportError(error: unknown): void {
  Sentry.captureException(error);
}
