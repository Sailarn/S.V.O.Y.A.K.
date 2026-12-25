import { type ReactNode, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { IconButton } from '@/components/core/IconButton';
import { cn } from '@/lib/cn';

/** The ‹ › in the accent, so they read as there to press; grey once there is nowhere to go. */
const ARROW = 'not-disabled:text-accent hover:not-disabled:text-gold-300 phone:hidden';

/** How far a finger has to travel sideways to count as a swipe, not a tap. */
const SWIPE_PX = 40;

/** Whether a press started on something that drags sideways itself — a seek bar, a button —
 *  and so is never a swipe. */
function ownsTheDrag(target: EventTarget): boolean {
  return target instanceof Element && target.closest('input, button') !== null;
}

/** Several things that do not fit on one screen, one at a time (D-98): swiped on a phone,
 *  stepped with ‹ › on a big screen, and dots underneath saying where you are — each a way
 *  to go straight there. Only the slide on screen is drawn, so a clip on another never
 *  plays unseen. One slide alone has neither arrows nor dots. */
export function Carousel({
  count,
  children,
}: {
  count: number;
  children: (index: number) => ReactNode;
}) {
  const { t } = useTranslation();
  const [index, setIndex] = useState(0);
  const pressedAt = useRef<number | null>(null);
  const go = (next: number) => setIndex(Math.max(0, Math.min(count - 1, next)));
  const single = count === 1;
  const slides = Array.from({ length: count }, (_, slide) => slide);

  return (
    <div className="flex min-h-0 w-full flex-1 flex-col gap-2">
      <div
        className="flex min-h-0 flex-1 touch-pan-y items-center gap-2"
        onPointerDown={(event) => {
          pressedAt.current = ownsTheDrag(event.target) ? null : event.clientX;
        }}
        onPointerUp={(event) => {
          const from = pressedAt.current;
          pressedAt.current = null;
          if (from === null) return;
          const travelled = event.clientX - from;
          if (Math.abs(travelled) >= SWIPE_PX) go(index + (travelled < 0 ? 1 : -1));
        }}
      >
        {single ? null : (
          <IconButton
            icon="chevron-left"
            label={t('carousel.previous')}
            variant="quiet"
            size="sm"
            className={ARROW}
            disabled={index === 0}
            onClick={() => go(index - 1)}
          />
        )}
        <div
          key={index}
          // A slide taller than the space scrolls within it, from its top: centred only while
          // it fits, so a long text never spills over what sits around the carousel.
          className="flex h-full min-h-0 min-w-0 flex-1 flex-col items-center justify-center-safe gap-3 overflow-y-auto"
        >
          {children(index)}
        </div>
        {single ? null : (
          <IconButton
            icon="chevron-right"
            label={t('carousel.next')}
            variant="quiet"
            size="sm"
            className={ARROW}
            disabled={index === count - 1}
            onClick={() => go(index + 1)}
          />
        )}
      </div>
      {single ? null : (
        <div className="flex shrink-0 justify-center gap-1.5">
          {slides.map((dot) => (
            <button
              key={dot}
              type="button"
              aria-label={t('carousel.item', { number: dot + 1, total: count })}
              aria-current={dot === index}
              onClick={() => go(dot)}
              className={cn(
                'h-2 cursor-pointer rounded-full transition-all',
                dot === index ? 'w-5 bg-accent' : 'w-2 bg-line-strong hover:bg-fg-muted',
              )}
            />
          ))}
        </div>
      )}
    </div>
  );
}
