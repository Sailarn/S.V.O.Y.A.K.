import { createSvoyakServer } from './server.ts';

const DEFAULT_PORT = 7777;

const port = Number(process.env.PORT ?? DEFAULT_PORT);
const host = process.env.HOST ?? '0.0.0.0';

const server = createSvoyakServer();

server.http.listen(port, host, () => {
  console.log(`S.V.O.Y.A.K server listening on http://${host}:${port}`);
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    void server.close().then(() => process.exit(0));
  });
}
