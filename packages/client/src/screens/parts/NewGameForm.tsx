import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { FormRow } from '@/components/forms/FormRow';
import { Input } from '@/components/forms/Input';
import { Slider } from '@/components/forms/Slider';
import { SoundMapEditor } from '@/screens/parts/SoundMapEditor';
import { RoomSettingsFields } from '@/screens/parts/settings/RoomSettingsFields';
import { PLAYER_LIMITS, rulesAreDefault, useNewGame } from '@/state/newGame';

/** The new game's own settings — its name and seats, then every room setting from the
 *  shared list (`ROOM_SETTINGS`), and its sounds (handoff: RulesForm). Reads and writes
 *  the new-game draft directly. */
export function NewGameForm() {
  const { t } = useTranslation();
  const [soundsOpen, setSoundsOpen] = useState(false);
  const state = useNewGame();

  return (
    <div className="flex flex-col gap-3">
      <Input
        label={t('newGame.name')}
        placeholder={t('newGame.namePlaceholder')}
        value={state.name}
        maxLength={40}
        onChange={(event) => state.setName(event.target.value)}
      />
      <FormRow label={t('newGame.players')}>
        <Slider
          value={state.players}
          min={PLAYER_LIMITS.min}
          max={PLAYER_LIMITS.max}
          step={1}
          aria-label={t('newGame.players')}
          onChange={(event) => state.setPlayers(Number(event.target.value))}
        />
      </FormRow>
      <RoomSettingsFields
        mode="draft"
        settings={{
          rules: state.rules,
          password: state.password,
          listed: state.listed,
          voiceLink: state.voiceLink,
        }}
        onChange={state.applySettings}
      />
      <Button
        variant="ghost"
        size="sm"
        icon="undo"
        className="self-start"
        disabled={rulesAreDefault(state.rules)}
        onClick={state.resetRules}
      >
        {t('newGame.defaults')}
      </Button>
      <FormRow label={t('newGame.soundMap')} hint={t('newGame.soundMapHint')} control="fit">
        <Button
          variant="secondary"
          size="sm"
          icon={soundsOpen ? 'chevron-up' : 'volume-2'}
          aria-expanded={soundsOpen}
          onClick={() => setSoundsOpen((open) => !open)}
        >
          {t('newGame.soundMapOpen')}
        </Button>
      </FormRow>
      {soundsOpen ? (
        // The device's own set (D-103): the room is given it when the game is created.
        <SoundMapEditor />
      ) : null}
    </div>
  );
}
