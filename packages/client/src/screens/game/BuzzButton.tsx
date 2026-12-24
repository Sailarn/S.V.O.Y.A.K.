import { useLayoutEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon, type IconName } from '@/components/core/Icon';
import { cn } from '@/lib/cn';
import { useShortcut } from '@/lib/shortcuts';
import { serverNow } from '@/net/connection';

export type BuzzState =
  | 'locked'
  | 'early'
  | 'armed'
  | 'pressed'
  | 'thinking'
  | 'won'
  | 'lost'
  | 'wrong'
  | 'passed'
  | 'away'
  | 'penalty'
  | 'back'
  | 'connecting';

/** Before the buzzers open: the button's outline alone, waiting to be filled (D-230). */
const OUTLINE = 'border-2 border-line-strong shadow-none';

const TONE: Record<BuzzState, string> = {
  locked: 'bg-surface-3 text-fg-secondary cursor-not-allowed',
  // Not open yet, but the room plays with false starts: an outline of the button it is about to
  // be, filled with gold by the signal. Pressing before that is the false start (D-230).
  early: `${OUTLINE} text-fg cursor-pointer hover:bg-white/6 active:bg-white/10`,
  armed: 'bg-gold-400 text-ink-1000 cursor-pointer hover:bg-gold-300 active:bg-(--gold-600)',
  // A press darkens the button and never moves it: the row stays exactly where it is.
  pressed: 'cursor-default bg-(--gold-600) text-ink-1000',
  // Won the race, the host has not judged yet — a holding state, neither win nor loss.
  thinking: 'cursor-default bg-(--gold-600) text-ink-1000',
  won: 'cursor-default bg-(--cyan-400) text-ink-1000',
  lost: 'bg-surface-2 text-fg-secondary cursor-not-allowed',
  // Answered and was wrong — a normal outcome, not a rules violation, so it reads calmer
  // than `penalty`: the same tone as `lost`, never the false start's red.
  wrong: 'bg-surface-2 text-fg-secondary cursor-not-allowed',
  // Passed on this question by choice (D-82): out, and as calm as a wrong answer.
  passed: 'bg-surface-2 text-fg-secondary cursor-not-allowed',
  // Locked by an early press for a moment (D-69): the gold button underneath, or its outline
  // while the buzzers are closed, and a red cover over it that shrinks away from both edges as
  // the lock runs out (`LockCover`).
  penalty: 'cursor-not-allowed bg-gold-400 text-[#FFE3E7] [text-shadow:0_1px_2px_#05070BCC]',
  // Still away at halfway (D-222): out of this question, as calmly as a pass.
  away: 'bg-surface-2 text-fg-secondary cursor-not-allowed',
  // Back after being away (D-222): held like a false start, under a calm cover, not a red one.
  back: 'cursor-not-allowed bg-gold-400 text-[#FFE3E7] [text-shadow:0_1px_2px_#05070BCC]',
  // The phone's connection is down: a press would be lost, so the button waits with it.
  connecting: 'bg-surface-3 text-fg-secondary cursor-not-allowed',
};

/** The colour of the cover a held button counts down under. */
const COVER: Partial<Record<BuzzState, string>> = {
  penalty: 'bg-red-500',
  back: 'bg-surface-3',
};

const ICON: Record<BuzzState, IconName> = {
  locked: 'lock',
  early: 'zap',
  armed: 'zap',
  pressed: 'zap',
  thinking: 'zap',
  won: 'check',
  lost: 'x',
  wrong: 'x',
  passed: 'hand',
  away: 'circle-slash',
  penalty: 'hourglass',
  back: 'hourglass',
  connecting: 'wifi-off',
};

/** A held button's lock: until when, out of how long, and — while the game is paused — the
 *  moment it stands still at. */
interface BuzzLock {
  until: number;
  totalMs: number;
  frozenAt: number | null;
  /** The buzzers are open under it: gold shows as the cover shrinks, else the outline. */
  open: boolean;
}

/** The red cover over a false-started button, drawn from the real deadline every frame
 *  (the same way the stage's ring is, D-56): full width when the lock starts, shrinking from
 *  both edges to nothing as it runs out, uncovering the button underneath. */
function LockCover({ lock, tone }: { lock: BuzzLock; tone: string }) {
  const { until, totalMs, frozenAt } = lock;
  const cover = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const element = cover.current;
    if (!element) return;
    let frame = 0;
    const tick = () => {
      const remainingMs = Math.max(0, until - (frozenAt ?? serverNow()));
      const fraction = totalMs > 0 ? Math.min(1, remainingMs / totalMs) : 0;
      element.style.transform = `scaleX(${fraction})`;
      if (remainingMs > 0 && frozenAt === null) frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [until, totalMs, frozenAt]);

  return (
    <span
      ref={cover}
      aria-hidden="true"
      className={cn('absolute inset-0 origin-center rounded-lg', tone)}
    />
  );
}

/** The player's own press, filling whatever the players strip gives it rather than the
 *  whole viewport (D-30's frame stays put; there is no separate phone screen for this
 *  yet). `pressed` is local and instant, from the touch itself; `thinking` arrives from the server once the
 *  collection window closes (`docs/12-question-engine.md`'s `armBuzzers`); `won`/`wrong`
 *  only exist once the host has actually judged. A false start (`penalty`) and a return from
 *  being away (`back`) carry their `lock`, for the cover that counts it down. */
export function BuzzButton({
  state,
  onPress,
  onAttempt,
  lock,
}: {
  state: BuzzState;
  onPress: () => void;
  /** Every press, whether or not the button takes it: for the diagnostics log. */
  onAttempt?: () => void;
  lock?: BuzzLock;
}) {
  const { t } = useTranslation();
  // Before the signal the button says what it says after it; only a screen reader, which
  // can't see it is still an outline, is told it is not the signal yet.
  const label = t(`board.buzz.${state === 'early' ? 'armed' : state}`);
  const pressable = state === 'armed' || state === 'early';
  useShortcut('buzz', onPress, pressable);

  return (
    <button
      type="button"
      disabled={!pressable}
      {...(state === 'early' ? { 'aria-label': t('board.buzz.early') } : {})}
      // The finger touching is the press: the release a click waits for comes later, and is
      // a later moment to stamp the buzz with. The click that follows a touch is ignored;
      // a keyboard press has no touch before it (`detail` 0) and is the press itself. A
      // disabled button still hears the touch, so the press checks for itself.
      onPointerDown={(event) => {
        if (event.pointerType === 'mouse' && event.button !== 0) return;
        onAttempt?.();
        if (pressable) onPress();
      }}
      onClick={(event) => {
        if (event.detail !== 0) return;
        onAttempt?.();
        if (pressable) onPress();
      }}
      className={cn(
        // One height in every state, and the label on one line, so nothing on the row moves.
        'relative flex h-16 w-full shrink-0 items-center justify-center gap-2 overflow-hidden whitespace-nowrap rounded-lg px-2 font-ui font-bold text-md shadow-2 transition-colors',
        TONE[state],
        lock && !lock.open && `${OUTLINE} bg-transparent`,
      )}
    >
      {lock ? <LockCover lock={lock} tone={COVER[state] ?? 'bg-red-500'} /> : null}
      <span className="relative flex min-w-0 items-center gap-2">
        <Icon name={ICON[state]} size={20} />
        <span className="truncate">{label}</span>
      </span>
    </button>
  );
}
