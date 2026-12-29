import { noteError } from './metrics/errors.ts';
import { startErrorReports } from './monitoring/errorReports.ts';
import { freezeLimitMs, takeFreezeNote, watchForFreeze } from './monitoring/freeze/watch.ts';
import { createSvoyakServer } from './server.ts';

const DEFAULT_PORT = 7777;

startErrorReports();

const port = Number(process.env.PORT ?? DEFAULT_PORT);
const host = process.env.HOST ?? '0.0.0.0';

// One request must never end the game for everybody: a bug in a handler is logged and
// the process keeps serving.
process.on('uncaughtException', (error) => {
  noteError(error);
  console.error('[svoyak] uncaught', error);
});
process.on('unhandledRejection', (error) => {
  noteError(error);
  console.error('[svoyak] unhandled rejection', error);
});

// The last run was ended for hanging: it could not report that itself.
const freezeNote = takeFreezeNote();
if (freezeNote !== null) noteError(new Error(freezeNote));

const server = createSvoyakServer();

server.http.listen(port, host, () => {
  console.log(`S.V.O.Y.A.K server listening on http://${host}:${port}`);
  const limitMs = freezeLimitMs();
  if (limitMs !== null) watchForFreeze(limitMs);
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    void server.close().then(() => process.exit(0));
  });
}
