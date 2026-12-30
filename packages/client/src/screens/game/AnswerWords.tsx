import { useRef } from 'react';
import { SlashedText } from '@/components/core/SlashedText';
import { CopyableText } from '@/components/feedback/CopyableText';
import { cn } from '@/lib/cn';
import { useFitText } from '@/lib/useFitText';

/** The smallest the words get, in pixels, before they scroll instead. */
const SMALLEST_PX = 12;

/** The answer in words, at `size`, or smaller where the room it is given is too little for
 *  that, so it never pushes its clip or itself off the stage. Too long even at the smallest,
 *  it scrolls in its own box, which keeps a few lines' height on a stage with none to give (a
 *  phone held sideways). */
export function AnswerWords({ texts, size }: { texts: string[]; size: string }) {
  const box = useRef<HTMLDivElement>(null);
  const span = useRef<HTMLDivElement>(null);
  useFitText({ box, span, text: texts.join('\n'), min: SMALLEST_PX });

  return (
    <div ref={box} className="min-h-12 w-full overflow-y-auto">
      <div ref={span} className={cn('flex flex-col gap-2 break-words', size)}>
        {texts.map((text, index) => (
          // The pack's own fixed answer, in its own order.
          // biome-ignore lint/suspicious/noArrayIndexKey: see above.
          <CopyableText key={index} text={text}>
            <p className="whitespace-pre-line text-balance font-bold font-display tracking-display">
              <SlashedText text={text} />
            </p>
          </CopyableText>
        ))}
      </div>
    </div>
  );
}
