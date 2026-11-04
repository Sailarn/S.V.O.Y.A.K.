import { useCallback, useState } from 'react';
import { Icon, type IconName } from '@/components/core/Icon';
import { cn } from '@/lib/cn';
import { useCloseOnOutsidePress } from '@/lib/useCloseOnOutsidePress';
import { useEscapeKey } from '@/lib/useEscapeKey';

/** One small badge in a seat's corner: its glyph, its colour, and what it means. */
export interface SeatMark {
  icon: IconName;
  tone: 'picking' | 'ready' | 'away' | 'passed';
  label: string;
}

const TONES: Record<SeatMark['tone'], string> = {
  picking: 'bg-gold-400 text-ink-1000',
  ready: 'bg-green-400 text-ink-1000',
  away: 'bg-red-500 text-[#FFF0F2]',
  passed: 'bg-ink-600 text-ink-100',
};

/** A seat's badges, in its top-right corner — only the glyph, so the card stays a face, a
 *  name and a score. Tapping (or focusing) one says what it means across the top of the
 *  card; a tap anywhere else or Escape hides it again. */
export function SeatMarks({ marks }: { marks: SeatMark[] }) {
  const [shown, setShown] = useState<number | null>(null);
  const close = useCallback(() => setShown(null), []);
  const containerRef = useCloseOnOutsidePress<HTMLDivElement>(shown !== null, close);
  useEscapeKey(close);

  if (marks.length === 0) return null;
  const label = shown === null ? null : marks[shown]?.label;

  return (
    <div ref={containerRef}>
      <div className="absolute top-1 right-1 z-10 flex gap-1">
        {marks.map((mark, index) => (
          <button
            key={`${mark.tone}:${mark.icon}`}
            type="button"
            aria-label={mark.label}
            aria-expanded={shown === index}
            onClick={() => setShown((was) => (was === index ? null : index))}
            // A keyboard reaching it reads it at once; a tap or a click toggles it instead.
            onFocus={(event) => {
              if (event.currentTarget.matches(':focus-visible')) setShown(index);
            }}
            onBlur={close}
            className={cn(
              'flex size-4 cursor-pointer items-center justify-center rounded-full phone:size-5',
              TONES[mark.tone],
            )}
          >
            <Icon name={mark.icon} size={10} />
          </button>
        ))}
      </div>
      {label ? (
        <span
          role="tooltip"
          className="absolute inset-x-1 top-6 z-10 rounded-sm border border-line bg-surface-3 px-1.5 py-1 text-center text-2xs text-fg-secondary shadow-2"
        >
          {label}
        </span>
      ) : null}
    </div>
  );
}
