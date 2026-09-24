import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/core/Icon';

/** A cat with no question, once handed over (D-85): SIGame simply gives the receiver its
 *  price. One card says so — who got what — with no clock and nothing to judge; the host's
 *  «Далі» goes back to the board, and the receiver picks next. */
export function GiftCard({ name, amount }: { name: string; amount: number }) {
  const { t } = useTranslation();
  return (
    <div className="flex h-full min-h-0 w-full flex-col items-center justify-center gap-4 overflow-y-auto p-3 text-center motion-safe:animate-[sv-show-in_var(--dur-reveal)_var(--ease-out)]">
      <Icon name="package" size={64} />
      <span className="font-bold font-display text-far-lg tracking-display">
        {t('board.secret.titles.secretNoQuestion')}
      </span>
      <span className="text-far-sm text-fg-secondary">{t('board.secret.gift', { name })}</span>
      <span className="font-bold font-mono text-far-2xl text-gold-400 tabular-nums leading-none">
        +{amount}
      </span>
    </div>
  );
}
