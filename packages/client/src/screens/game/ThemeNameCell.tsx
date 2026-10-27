import { useRef } from 'react';
import { cn } from '@/lib/cn';
import { type FitGroup, useFitText } from '@/lib/useFitText';

/** One row's own theme name — sized by `useFitText` against its own real, rendered text
 *  rather than an estimated characters-per-line, and grouped with every other name in the
 *  round (`group`) so a short name never reads larger than a long neighbour just because
 *  it could: the round shares one size, the smallest that fits all of them. Wrapping onto
 *  a second line, and `line-clamp-2` beyond that, are the fallback for a name so long even
 *  the group's own floor cannot fit it on one — the last resort, not the usual case. */
export function ThemeNameCell({
  name,
  widthPercent,
  maxFontSize,
  padding,
  radius,
  group,
}: {
  name: string;
  widthPercent: number;
  maxFontSize: number;
  padding: number;
  radius: number;
  group: FitGroup;
}) {
  const box = useRef<HTMLDivElement>(null);
  const span = useRef<HTMLSpanElement>(null);
  useFitText({ box, span, text: name, max: maxFontSize, group });

  return (
    <div
      title={name}
      style={{
        flex: `0 0 ${widthPercent}%`,
        maxWidth: `${widthPercent}%`,
        padding,
        borderRadius: radius,
      }}
      className={cn(
        'flex min-w-0 items-stretch overflow-hidden text-center',
        'border border-(--cell-theme-border) bg-(--cell-theme-bg) font-ui font-semibold text-fg',
        '[text-shadow:0_2px_4px_#05070B80]',
      )}
    >
      <div ref={box} className="flex min-h-0 min-w-0 flex-1 items-center justify-center">
        <span ref={span} className="line-clamp-2 break-words">
          {name}
        </span>
      </div>
    </div>
  );
}
