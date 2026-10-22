/** The game's actions a key can press on a computer, as SIGame has them (D-179). */
export const SHORTCUTS = ['buzz', 'pass', 'next', 'right', 'wrong', 'pause'] as const;
export type Shortcut = (typeof SHORTCUTS)[number];

/** Which keys press each action — by the key's place on the keyboard (`KeyboardEvent.code`),
 *  so they are the same keys whatever the keyboard's language. */
export type KeyBindings = Record<Shortcut, readonly string[]>;

export const DEFAULT_KEYS: KeyBindings = {
  buzz: ['Space'],
  pass: ['Slash'],
  next: ['ArrowRight'],
  right: ['Equal', 'NumpadAdd'],
  wrong: ['Minus', 'NumpadSubtract'],
  pause: ['KeyP'],
};

/** The bindings with `code` given to `shortcut` alone: taken from whichever action held it. */
export function withKey(keys: KeyBindings, shortcut: Shortcut, code: string): KeyBindings {
  const next = { ...keys };
  for (const action of SHORTCUTS) next[action] = keys[action].filter((bound) => bound !== code);
  next[shortcut] = [code];
  return next;
}
