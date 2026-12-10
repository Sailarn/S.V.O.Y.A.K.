import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/core/Icon';

/** How fast a seat pressed in the latest buzzer race, in seconds after the buzzers opened —
 *  for the table to see who tried and by how much they lost. */
export function PressTime({ ms }: { ms: number }) {
  const { t, i18n } = useTranslation();
  const seconds = (ms / 1000).toLocaleString(i18n.language, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  return (
    <span
      className="flex w-full items-center justify-center gap-1 font-mono text-2xs text-fg-muted tabular-nums"
      title={t('seat.pressTime', { seconds })}
    >
      <Icon name="zap" size={11} />
      {t('seat.pressSeconds', { seconds })}
    </span>
  );
}
