/** What a public server allows (D-163). Each is a server setting; `0` switches it off. */
const DEFAULTS = {
  SVOYAK_ROOMS_PER_HOUR: 10,
  SVOYAK_UPLOADS_PER_HOUR: 20,
  SVOYAK_SOUNDS_PER_HOUR: 200,
  SVOYAK_MEDIA_FETCHES_PER_HOUR: 1000,
  SVOYAK_MEDIA_FETCH_MB_PER_HOUR: 1024,
  SVOYAK_MEDIA_FETCH_MB_PER_DAY: 20480,
  SVOYAK_CONVERTS_PER_HOUR: 120,
  SVOYAK_MAX_ROOMS: 200,
  SVOYAK_MIN_FREE_DISK_MB: 3072,
  SVOYAK_CONNECTIONS_PER_ADDRESS: 40,
  SVOYAK_MAX_CONNECTIONS: 1000,
  SVOYAK_MESSAGES_PER_SECOND: 30,
  SVOYAK_ADMIN_LOGINS_PER_15_MIN: 5,
  SVOYAK_ADMIN_FAILURES_PER_HOUR: 30,
} as const;

export type LimitName = keyof typeof DEFAULTS;

export const LIMIT_NAMES = Object.keys(DEFAULTS) as LimitName[];

/** The limit as set for this server: `Infinity` when switched off, the default when the
 *  setting is missing or not a number. */
export function limitOf(name: LimitName): number {
  const raw = process.env[name];
  const value = raw === undefined || raw.trim() === '' ? Number.NaN : Number(raw);
  if (!Number.isFinite(value) || value < 0) return DEFAULTS[name];
  return value === 0 ? Number.POSITIVE_INFINITY : value;
}
