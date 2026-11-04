import { useTranslation } from 'react-i18next';
import { LangSwitch } from '@/components/core/LangSwitch';
import { VolumeControl } from '@/components/core/VolumeControl';
import { FormRow } from '@/components/forms/FormRow';
import { Switch } from '@/components/forms/Switch';
import { useAccount } from '@/state/account';
import { useSettings } from '@/state/settings';

/** Settings' main tab: language, one general volume for the game's sounds and music, and a
 *  switch each for the menu music and the game's sounds (D-89). A question's media keeps its
 *  own volume, on its player (D-88). */
export function GeneralSettings() {
  const { t } = useTranslation();
  const language = useAccount((state) => state.language);
  const changeLanguage = useAccount((state) => state.changeLanguage);
  const volume = useSettings((state) => state.volume);
  const setVolume = useSettings((state) => state.setVolume);
  const music = useSettings((state) => state.music);
  const setMusic = useSettings((state) => state.setMusic);
  const gameSounds = useSettings((state) => state.gameSounds);
  const setGameSounds = useSettings((state) => state.setGameSounds);

  return (
    <>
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
    </>
  );
}
