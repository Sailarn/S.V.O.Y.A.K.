import { deviceStorage } from '@/lib/deviceStorage';

const PACK_KEYS_KEY = 'svoyak.packKeys';
/** The packs this browser keeps keys for, newest last — a host uploads a handful. */
const KEPT_KEYS = 20;

type PackKeys = Record<string, string>;

function readPackKeys(): PackKeys {
  try {
    const kept: unknown = JSON.parse(deviceStorage().getItem(PACK_KEYS_KEY) ?? '{}');
    return typeof kept === 'object' && kept !== null ? (kept as PackKeys) : {};
  } catch {
    return {};
  }
}

let keys: PackKeys = readPackKeys();

/** Keeps the key the server gave this browser for a pack it uploaded: what opens the pack's
 *  questions and answers in the inspector, here and after a reload. */
export function rememberPackKey(packId: string, packKey: string): void {
  const { [packId]: _replaced, ...others } = keys;
  const newest = Object.entries({ ...others, [packId]: packKey }).slice(-KEPT_KEYS);
  keys = Object.fromEntries(newest);
  try {
    window.localStorage.setItem(PACK_KEYS_KEY, JSON.stringify(keys));
  } catch {
    // Kept for this page only: the inspector still opens until it is reloaded.
  }
}

/** The key for a pack this browser uploaded; null for anyone else's. */
export function packKeyFor(packId: string): string | null {
  return keys[packId] ?? null;
}
