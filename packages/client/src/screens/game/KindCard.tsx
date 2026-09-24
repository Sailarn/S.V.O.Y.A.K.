import type { QuestionKind } from '@svoyak/siq';
import { useTranslation } from 'react-i18next';
import { Icon, type IconName } from '@/components/core/Icon';

const ICONS: Partial<Record<QuestionKind, IconName>> = {
  noRisk: 'shield',
  stake: 'gavel',
  forAll: 'users',
  stakeAll: 'coins',
};

/** A special question's own card, after its theme and price and before the question (D-84):
 *  what kind it is, and in a line what that means for the table. It waits for the host's
 *  «Далі», as the theme-and-price card does. */
export function KindCard({ kind }: { kind: QuestionKind }) {
  const { t } = useTranslation();
  return (
    <div className="flex h-full min-h-0 w-full flex-col items-center justify-center gap-4 overflow-y-auto p-3 text-center motion-safe:animate-[sv-show-in_var(--dur-reveal)_var(--ease-out)]">
      <Icon name={ICONS[kind] ?? 'info'} size={64} />
      <span className="font-bold font-display text-far-lg tracking-display">
        {t(`board.kinds.${kind}.title`)}
      </span>
      <p className="max-w-xl text-far-sm text-fg-secondary">{t(`board.kinds.${kind}.rule`)}</p>
    </div>
  );
}
