import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

/** How a phone, with no room for two columns, shows the words and their clip: `strip`, side
 *  by side to swipe, the words first and the clip peeking in; `stack`, the words above the
 *  clip, in half the height at most. */
type OnPhone = 'strip' | 'stack';

const ON_PHONE: Record<OnPhone, { both: string; words: string; media: string }> = {
  strip: {
    both: 'phone:snap-x phone:snap-mandatory phone:overflow-x-auto',
    words: 'phone:w-[85%] phone:snap-center',
    media: 'phone:w-[85%] phone:shrink-0 phone:snap-center',
  },
  stack: { both: 'phone:flex-col', words: 'phone:max-h-1/2', media: 'phone:flex-1' },
};

/** An answer's words and its clip or picture sharing the stage (D-94, D-248): on a big screen
 *  the words on the left, in two fifths of it. */
export function AnswerWithMedia({
  words,
  media,
  onPhone,
}: {
  words: ReactNode;
  media: ReactNode;
  onPhone: OnPhone;
}) {
  const phone = ON_PHONE[onPhone];
  return (
    // Both columns stretch to the full height: the clip's column needs a height to fit
    // into; each centres its own content.
    <div className={cn('flex min-h-0 w-full flex-1 gap-4', phone.both)}>
      <div
        className={cn(
          'flex min-h-0 shrink-0 flex-col items-center justify-center desk:w-2/5',
          phone.words,
        )}
      >
        {words}
      </div>
      <div
        className={cn(
          'flex min-h-0 flex-col items-center justify-center gap-2 desk:flex-1',
          phone.media,
        )}
      >
        {media}
      </div>
    </div>
  );
}
