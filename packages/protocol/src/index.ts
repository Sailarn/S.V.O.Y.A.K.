import { z } from 'zod';

/** The WebSocket endpoint path, shared so client and server can't drift. */
export const SOCKET_PATH = '/ws';

export const HEALTH_PATH = '/api/health';

export const HealthResponse = z.object({
  ok: z.literal(true),
  serverTime: z.number(),
});
export type HealthResponse = z.infer<typeof HealthResponse>;

/** First message on every connection. `serverTime` seeds the clock offset (D-07). */
export const Welcome = z.object({
  t: z.literal('welcome'),
  serverTime: z.number(),
});

export const ServerMessage = z.discriminatedUnion('t', [Welcome]);
export type ServerMessage = z.infer<typeof ServerMessage>;

/** Parses one raw frame from the server; `null` for anything that isn't a known message. */
export function parseServerMessage(raw: string): ServerMessage | null {
  try {
    const result = ServerMessage.safeParse(JSON.parse(raw));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}
