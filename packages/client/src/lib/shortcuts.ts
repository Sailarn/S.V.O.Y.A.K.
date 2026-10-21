import { useEffect, useRef } from 'react';

/** The game's keys on a computer, as SIGame has them: by the key's place on the keyboard
 *  (`KeyboardEvent.code`), so they are the same keys whatever the keyboard's language. */
export const SHORTCUTS = {
  buzz: { codes: ['Space'], hint: 'space' },
  pass: { codes: ['Slash'], hint: '/' },
  next: { codes: ['ArrowRight'], hint: '→' },
  right: { codes: ['Equal', 'NumpadAdd'], hint: '+' },
  wrong: { codes: ['Minus', 'NumpadSubtract'], hint: '−' },
} as const satisfies Record<string, { codes: readonly string[]; hint: string }>;

export type Shortcut = keyof typeof SHORTCUTS;

/** The one hint that is a word, not a symbol: shown in the screen's own language. */
export const WORD_HINT = 'space';

/** What of a key press decides whether it is a shortcut. */
export interface KeyPress {
  code: string;
  repeat: boolean;
  withModifier: boolean;
  /** Typed into a text field, where every key is the field's. */
  inField: boolean;
}

/** The shortcut a key press is, given how many buttons on screen hold each one — or null.
 *  A key two buttons hold does nothing: guessing which one meant is worse than nothing. */
export function shortcutFor(press: KeyPress, held: ReadonlyMap<Shortcut, number>): Shortcut | null {
  if (press.repeat || press.withModifier || press.inField) return null;
  for (const [shortcut, count] of held) {
    const codes: readonly string[] = SHORTCUTS[shortcut].codes;
    if (count === 1 && codes.includes(press.code)) return shortcut;
  }
  return null;
}

const handlers = new Map<Shortcut, Set<() => void>>();

function heldCounts(): Map<Shortcut, number> {
  return new Map([...handlers].map(([shortcut, set]) => [shortcut, set.size]));
}

function isField(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}

function onKeyDown(event: KeyboardEvent): void {
  const shortcut = shortcutFor(
    {
      code: event.code,
      repeat: event.repeat,
      withModifier: event.ctrlKey || event.metaKey || event.altKey,
      inField: isField(event.target),
    },
    heldCounts(),
  );
  if (shortcut === null) return;
  // A focused button would take Space or Enter as a click of its own as well.
  event.preventDefault();
  for (const press of handlers.get(shortcut) ?? []) press();
}

function hold(shortcut: Shortcut, press: () => void): () => void {
  if (handlers.size === 0) document.addEventListener('keydown', onKeyDown);
  const set = handlers.get(shortcut) ?? new Set();
  set.add(press);
  handlers.set(shortcut, set);
  return () => {
    set.delete(press);
    if (set.size === 0) handlers.delete(shortcut);
    if (handlers.size === 0) document.removeEventListener('keydown', onKeyDown);
  };
}

/** Holds `shortcut` for as long as the caller is on screen and `enabled`, pressing `onPress`. */
export function useShortcut(
  shortcut: Shortcut | undefined,
  onPress: () => void,
  enabled: boolean,
): void {
  const latest = useRef(onPress);
  latest.current = onPress;

  useEffect(() => {
    if (!shortcut || !enabled) return;
    return hold(shortcut, () => latest.current());
  }, [shortcut, enabled]);
}
