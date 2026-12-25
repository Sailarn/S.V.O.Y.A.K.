import { useEffect, useRef } from 'react';
import type { KeyBindings, Shortcut } from '@/lib/keyBindings';
import { useKeys } from '@/state/keys';

/** What of a key press decides whether it is a shortcut. */
export interface KeyPress {
  code: string;
  repeat: boolean;
  withModifier: boolean;
  /** Typed into a text field, where every key is the field's. */
  inField: boolean;
}

/** The shortcut a key press is, given the keys bound and how many buttons on screen hold
 *  each action — or null. A key two buttons hold does nothing: guessing which one was meant
 *  is worse than nothing. */
export function shortcutFor(
  press: KeyPress,
  held: ReadonlyMap<Shortcut, number>,
  keys: KeyBindings,
): Shortcut | null {
  if (press.repeat || press.withModifier || press.inField) return null;
  for (const [shortcut, count] of held) {
    if (count === 1 && keys[shortcut].includes(press.code)) return shortcut;
  }
  return null;
}

/** What a shortcut's button does when its key goes down; a held one hands back what to do
 *  once the key is let go. */
type Press = () => unknown;

const handlers = new Map<Shortcut, Set<Press>>();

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
    useKeys.getState().keys,
  );
  if (shortcut === null) return;
  // A focused button would take Space or Enter as a click of its own as well.
  event.preventDefault();
  const releases = [...(handlers.get(shortcut) ?? [])].map((press) => press());
  onceLetGo(event.code, () => {
    for (const release of releases) if (typeof release === 'function') release();
  });
}

/** Calls `release` when the key goes up, or when the window stops hearing of it. */
function onceLetGo(code: string, release: () => void): void {
  const up = new AbortController();
  const done = () => {
    up.abort();
    release();
  };
  const { signal } = up;
  document.addEventListener('keyup', (event) => event.code === code && done(), { signal });
  window.addEventListener('blur', done, { signal });
}

function hold(shortcut: Shortcut, press: Press): () => void {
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
  onPress: Press,
  enabled: boolean,
): void {
  const latest = useRef(onPress);
  latest.current = onPress;

  useEffect(() => {
    if (!shortcut || !enabled) return;
    return hold(shortcut, () => latest.current());
  }, [shortcut, enabled]);
}
