import type { BoardTheme, ShowState } from '@svoyak/protocol';
import { useLayoutEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';
import { useServerTimeReached } from '@/lib/useServerTimeReached';
import { serverNow } from '@/net/connection';
import { CARD, COMES_IN } from '@/screens/game/ShowCards';
import { entryAt, nextEntryAt } from '@/screens/game/showReveal';

/** Every theme of the game scrolling up past the table, SIGame's way: in from the bottom,
 *  the last one gone off the top as the card's time runs out. Somebody arriving late picks
 *  it up where it is; a pause holds it. */
export function ThemeScroll({
  themes,
  show,
  heldAt,
}: {
  themes: string[];
  show: ShowState;
  heldAt: number | null;
}) {
  const { t } = useTranslation();
  const frame = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);

  useLayoutEffect(() => {
    const frameElement = frame.current;
    const listElement = list.current;
    if (!frameElement || !listElement || show.until === null) return;

    const animation = listElement.animate(
      [
        { transform: `translateY(${frameElement.clientHeight}px)` },
        { transform: `translateY(${-listElement.offsetHeight}px)` },
      ],
      { duration: show.until - show.startedAt, easing: 'linear', fill: 'both' },
    );
    animation.currentTime = Math.max(0, (heldAt ?? serverNow()) - show.startedAt);
    if (heldAt !== null) animation.pause();
    return () => animation.cancel();
  }, [show.startedAt, show.until, heldAt]);

  return (
    <div className="flex h-full min-h-0 w-full flex-col items-center gap-2 p-3">
      <span className="sv-label shrink-0">{t('show.gameThemes')}</span>
      <div ref={frame} className="relative min-h-0 w-full flex-1 overflow-hidden">
        <ul
          ref={list}
          className="absolute inset-x-0 top-0 flex flex-col items-center gap-3 text-center"
        >
          {themes.map((theme, index) => (
            // A pack's own fixed list of themes; two may share a name.
            // biome-ignore lint/suspicious/noArrayIndexKey: see above.
            <li key={index} className="font-bold font-display text-far-lg tracking-display">
              {theme}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** The round's themes one at a time, each on its own for a moment, as big as it goes, with
 *  the author's note on it when there is one. */
export function RoundThemes({
  themes,
  show,
  heldAt,
}: {
  themes: BoardTheme[];
  show: ShowState;
  heldAt: number | null;
}) {
  const pace = {
    startedAt: show.startedAt,
    until: show.until ?? show.startedAt,
    total: themes.length,
  };
  // Re-renders as each theme comes up; which one is up is read off the clock.
  useServerTimeReached(heldAt === null ? nextEntryAt(pace, serverNow()) : null);
  const current = entryAt(pace, heldAt ?? serverNow());

  return (
    <div className={CARD}>
      <span
        key={current}
        className={cn(
          'max-w-full break-words font-bold font-display text-far-xl tracking-display',
          COMES_IN,
        )}
      >
        {themes[current]?.name}
      </span>
      {themes[current]?.comment ? (
        <p className="max-w-xl whitespace-pre-line text-fg-secondary text-sm">
          {themes[current]?.comment}
        </p>
      ) : null}
    </div>
  );
}
