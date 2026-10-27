import { useTranslation } from 'react-i18next';
import { IconButton } from '@/components/core/IconButton';
import { LangSwitch } from '@/components/core/LangSwitch';
import { VolumeControl } from '@/components/core/VolumeControl';
import { FormRow } from '@/components/forms/FormRow';
import { Switch } from '@/components/forms/Switch';
import { BarSpacer, Screen, ScreenBar, Wordmark } from '@/components/Screen';
import { useIndexable } from '@/lib/useIndexable';
import { useLayout } from '@/lib/useLayout';
import { KeysSettings } from '@/screens/parts/KeysSettings';
import { useAccount } from '@/state/account';
import { useSettings } from '@/state/settings';

/** This device's settings, the same on both layouts: language, one general volume for the
 *  game's sounds and music, and a switch each for the menu music and the game's sounds
 *  (D-89). Sound is here on the phone too, because that is the layout most people play on.
 *  A question's media keeps its own volume, on its player (D-88). */
export function SettingsScreen({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation();
  useIndexable(false);
  const language = useAccount((state) => state.language);
  const changeLanguage = useAccount((state) => state.changeLanguage);
  const volume = useSettings((state) => state.volume);
  const setVolume = useSettings((state) => state.setVolume);
  const music = useSettings((state) => state.music);
  const setMusic = useSettings((state) => state.setMusic);
  const gameSounds = useSettings((state) => state.gameSounds);
  const setGameSounds = useSettings((state) => state.setGameSounds);
  // A phone has no keys to set.
  const desk = useLayout() === 'd';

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
        <FormRow label={t('settings.music')} hint={t('settings.musicHint')} control="fit">
          <Switch
            checked={music}
            label={music ? t('newGame.on') : t('newGame.off')}
            onChange={setMusic}
          />
        </FormRow>
        <FormRow label={t('settings.gameSounds')} hint={t('settings.gameSoundsHint')} control="fit">
          <Switch
            checked={gameSounds}
            label={gameSounds ? t('newGame.on') : t('newGame.off')}
            onChange={setGameSounds}
          />
        </FormRow>
        {desk ? <KeysSettings /> : null}
      </div>
    </Screen>
  );
}
