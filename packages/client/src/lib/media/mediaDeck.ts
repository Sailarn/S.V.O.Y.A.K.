import { SILENT_WAV } from '@/lib/media/silence';

export type MediaKind = 'audio' | 'video';

/** The parts of a media element the deck touches — a real `<audio>`/`<video>`, or a fake. */
export type DeckElement = Pick<
  HTMLMediaElement,
  'src' | 'muted' | 'play' | 'pause' | 'load' | 'removeAttribute' | 'remove'
>;

export interface MediaDeck<Element extends DeckElement> {
  /** A free element of this kind — a pooled one when there is one, so its unlock carries
   *  over; a fresh one otherwise. */
  claim: (kind: MediaKind) => Element;
  /** Stops an element, empties it and takes it off the page, ready to be claimed again. */
  release: (element: Element) => void;
  /** Plays every free pooled element once, unmuted, on a silent clip — to be called inside
   *  a user gesture, which is what earns each element its right to play sound later. */
  unlock: () => void;
  /** Every pooled element has been unlocked; nothing is left to listen for gestures for. */
  allUnlocked: () => boolean;
}

/** The few media elements every question plays through (D-67). Safari grants the right to
 *  play sound per element, and only from a user gesture — so rather than a fresh element per
 *  question, which would start locked every time, the same ones are reused, each unlocked
 *  once, on the first tap anywhere in the app. */
export function createMediaDeck<Element extends DeckElement>(options: {
  size: number;
  create: (kind: MediaKind) => Element;
}): MediaDeck<Element> {
  const kindOf = new Map<Element, MediaKind>();
  const free = new Set<Element>();
  const unlocked = new Set<Element>();
  for (const kind of ['audio', 'video'] as const) {
    for (let index = 0; index < options.size; index += 1) {
      const element = options.create(kind);
      kindOf.set(element, kind);
      free.add(element);
    }
  }

  return {
    claim: (kind) => {
      const pooled = [...free].find((element) => kindOf.get(element) === kind);
      if (!pooled) return options.create(kind);
      free.delete(pooled);
      return pooled;
    },
    release: (element) => {
      element.pause();
      element.removeAttribute('src');
      element.load();
      element.remove();
      if (kindOf.has(element)) free.add(element);
    },
    unlock: () => {
      for (const element of free) {
        if (unlocked.has(element)) continue;
        element.src = SILENT_WAV;
        element.muted = false;
        element
          .play()
          .then(() => {
            unlocked.add(element);
            // Claimed for a question in the meantime: that question's playback is its own.
            if (free.has(element)) element.pause();
          })
          .catch(() => undefined);
      }
    },
    allUnlocked: () => unlocked.size === kindOf.size,
  };
}
