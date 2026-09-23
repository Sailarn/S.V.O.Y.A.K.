import { useTranslation } from 'react-i18next';
import { IconButton } from '@/components/core/IconButton';
import { LangSwitch } from '@/components/core/LangSwitch';
import { VolumeControl } from '@/components/core/VolumeControl';
import { FormRow } from '@/components/forms/FormRow';
import { BarSpacer, Screen, ScreenBar, Wordmark } from '@/components/Screen';
import { useIndexable } from '@/lib/useIndexable';
import { useAccount } from '@/state/account';
import { useSettings } from '@/state/settings';

/** Two settings, the same two on both layouts: language and one general volume. Sound
 *  is here on the phone too, because that is the layout most people play on. */
export function SettingsScreen({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation();
  useIndexable(false);
  const language = useAccount((state) => state.language);
  const changeLanguage = useAccount((state) => state.changeLanguage);
  const volume = useSettings((state) => state.volume);
  const setVolume = useSettings((state) => state.setVolume);

  return (
    <Screen>
      <ScreenBar>
        <IconButton
          icon="arrow-left"
          label={t('bar.back')}
          variant="quiet"
          size="sm"
          className="phone:size-10"
          onClick={onBack}
        />
        <Wordmark>{t('settings.title')}</Wordmark>
        <BarSpacer />
      </ScreenBar>

      <div className="mx-auto flex w-full max-w-130 min-w-0 flex-col gap-3 overflow-y-auto p-5 phone:p-4">
        <FormRow label={t('settings.language')} control="fit">
          <LangSwitch
            value={language}
            onChange={changeLanguage}
            compact={false}
            label={t('bar.language')}
            className="w-full justify-between"
          />
        </FormRow>
        <FormRow label={t('settings.sound')} align="start">
          <VolumeControl level={volume} onChange={setVolume} />
        </FormRow>
      </div>
    </Screen>
  );
}
