import { createMediaDeck, type MediaKind } from '@/lib/media/mediaDeck';
import { unlockSounds } from '@/lib/sound/soundBoard';

/** How many elements of each kind the deck keeps. A question shows one or two clips at a
 *  time (a prompt, its answer); a third is spare. */
const DECK_SIZE = 3;

/** The app's own deck of question media elements (D-67). */
export const mediaDeck = createMediaDeck({
  size: DECK_SIZE,
  create: (kind: MediaKind) => document.createElement(kind),
});

// `click` and `touchend` are what iOS counts as a person's own tap; `pointerdown` and
// `keydown` catch the rest early.
const GESTURES = ['pointerdown', 'keydown', 'touchend', 'click'] as const;

/** Unlocks the deck on the person's first gestures anywhere in the app — joining, tapping
 *  the board, anything — and stops listening once every element is unlocked. The game's own
 *  sounds (D-89) listen for good: a sound the browser put to sleep later wakes on the next
 *  tap (D-136). */
export function installMediaUnlock(): void {
  const onGesture = () => {
    mediaDeck.unlock();
    if (!mediaDeck.allUnlocked()) return;
    for (const gesture of GESTURES) document.removeEventListener(gesture, onGesture, true);
  };
  for (const gesture of GESTURES) {
    document.addEventListener(gesture, onGesture, true);
    document.addEventListener(gesture, unlockSounds, true);
  }
}
