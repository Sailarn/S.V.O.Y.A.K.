/** The server keeps nothing for long (D-162): a room goes a day after the last person left
 *  it, a pack a day after the last room that used it. `SVOYAK_ROOM_TTL_HOURS` and
 *  `SVOYAK_PACK_TTL_HOURS` set them for a server. */
const DEFAULT_TTL_HOURS = 24;
const MS_PER_HOUR = 60 * 60 * 1000;

function hoursSetting(name: string): number {
  const hours = Number(process.env[name] ?? DEFAULT_TTL_HOURS);
  return (Number.isFinite(hours) && hours > 0 ? hours : DEFAULT_TTL_HOURS) * MS_PER_HOUR;
}

/** How long a room with nobody in it is kept. */
export function roomTtlMs(): number {
  return hoursSetting('SVOYAK_ROOM_TTL_HOURS');
}

/** How long a pack no room points at is kept. */
export function packTtlMs(): number {
  return hoursSetting('SVOYAK_PACK_TTL_HOURS');
}
