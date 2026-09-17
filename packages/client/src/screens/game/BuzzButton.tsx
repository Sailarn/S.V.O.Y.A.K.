import { useTranslation } from 'react-i18next';
import { Icon, type IconName } from '@/components/core/Icon';
import { cn } from '@/lib/cn';

export type BuzzState =
  | 'locked'
  | 'armed'
  | 'pressed'
  | 'thinking'
  | 'won'
  | 'lost'
  | 'wrong'
  | 'penalty';

const TONE: Record<BuzzState, string> = {
  locked: 'bg-surface-3 text-fg-secondary cursor-not-allowed',
  armed: 'bg-gold-400 text-ink-1000 cursor-pointer hover:bg-gold-300 active:translate-y-1',
  pressed: 'translate-y-1 cursor-default bg-(--gold-600) text-ink-1000',
  // Won the race, the host has not judged yet — a holding state, neither win nor loss.
  thinking: 'cursor-default bg-(--gold-600) text-ink-1000',
  won: 'cursor-default bg-(--cyan-400) text-ink-1000',
  lost: 'bg-surface-2 text-fg-secondary cursor-not-allowed',
  // Answered and was wrong — a normal outcome, not a rules violation, so it reads calmer
  // than `penalty`: the same tone as `lost`, never the false start's red.
  wrong: 'bg-surface-2 text-fg-secondary cursor-not-allowed',
  penalty: 'cursor-not-allowed bg-red-500 text-[#FFE3E7]',
};

const ICON: Record<BuzzState, IconName> = {
  locked: 'lock',
  armed: 'zap',
  pressed: 'zap',
  thinking: 'zap',
  won: 'check',
  lost: 'x',
  wrong: 'x',
  penalty: 'x',
};

/** The player's own press, filling whatever the players strip gives it rather than the
 *  whole viewport (D-30's frame stays put; there is no separate phone screen for this
 *  yet). `pressed` is local and instant; `thinking` arrives from the server once the
 *  collection window closes (`docs/12-question-engine.md`'s `armBuzzers`); `won`/`wrong`
 *  only exist once the host has actually judged. */
export function BuzzButton({ state, onPress }: { state: BuzzState; onPress: () => void }) {
  const { t } = useTranslation();
  const label = t(`board.buzz.${state}`);

  return (
    <button
      type="button"
      disabled={state !== 'armed'}
      onClick={onPress}
      className={cn(
        'flex min-h-16 w-full shrink-0 items-center justify-center gap-2 rounded-lg font-ui font-bold text-md shadow-2 transition-transform',
        TONE[state],
      )}
    >
      <Icon name={ICON[state]} size={20} />
      {label}
    </button>
  );
}
