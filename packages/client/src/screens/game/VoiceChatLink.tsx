import { useTranslation } from 'react-i18next';
import { buttonClasses } from '@/components/core/Button';
import { Icon } from '@/components/core/Icon';

/** The table's voice chat (D-152), when the host gave one: opens in a tab of its own, and
 *  tells that page nothing about this one. */
export function VoiceChatLink({ link }: { link: string | null }) {
  const { t } = useTranslation();
  if (!link) return null;

  return (
    <a
      href={link}
      target="_blank"
      rel="noopener noreferrer"
      className={buttonClasses({ variant: 'secondary', size: 'md' })}
    >
      <Icon name="message-square" size={18} />
      {t('share.voiceChat')}
    </a>
  );
}
