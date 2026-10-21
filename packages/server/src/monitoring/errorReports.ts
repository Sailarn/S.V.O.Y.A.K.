import { realpathSync } from 'node:fs';
import { basename, dirname } from 'node:path';
import * as Sentry from '@sentry/node';

/** The process's own last-resort handlers keep the server up (main.ts); Sentry's would end
 *  it on the first stray error. */
const EXITING_INTEGRATIONS = new Set(['OnUncaughtException', 'OnUnhandledRejection']);

/** The release this process runs, as the deploy named its folder (`<date>-<commit>`) —
 *  `/opt/svoyak/releases/<release>/packages/server`; none when run from a checkout. */
function release(): string | undefined {
  try {
    const releaseFolder = dirname(dirname(realpathSync(process.cwd())));
    return dirname(releaseFolder).endsWith('releases') ? basename(releaseFolder) : undefined;
  } catch {
    return undefined;
  }
}

/** Errors the server survived go to Sentry too (D-168), when `SVOYAK_SENTRY_DSN` is set:
 *  errors only — no tracing, no addresses, no names. */
export function startErrorReports(): void {
  const dsn = process.env.SVOYAK_SENTRY_DSN;
  if (!dsn) return;
  const named = release();
  Sentry.init({
    dsn,
    ...(named ? { release: named } : {}),
    environment: process.env.SVOYAK_ENVIRONMENT ?? 'production',
    dataCollection: { userInfo: false },
    integrations: (defaults) => defaults.filter((each) => !EXITING_INTEGRATIONS.has(each.name)),
    initialScope: { tags: { app: 'server' } },
  });
}

export function reportError(error: unknown): void {
  Sentry.captureException(error);
}
