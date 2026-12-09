import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TabStrip } from '@/components/core/TabStrip';
import { FormRow } from '@/components/forms/FormRow';
import { Input } from '@/components/forms/Input';
import { Slider } from '@/components/forms/Slider';
import { ReadingPreview } from '@/screens/parts/ReadingPreview';
import { RulesPresetButtons } from '@/screens/parts/RulesPresetButtons';
import { SoundMapEditor } from '@/screens/parts/SoundMapEditor';
import { RoomSettingsFields } from '@/screens/parts/settings/RoomSettingsFields';
import { SETTINGS_TABS, type SettingsTab } from '@/screens/parts/settings/roomSettings';
import { PLAYER_LIMITS, useNewGame } from '@/state/newGame';

/** The game itself: its name and how many seats. */
function GameTab() {
  const { t } = useTranslation();
  const state = useNewGame();
  return (
    <>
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
    </>
  );
}

/** The new game's own settings in SIGame's tabs — the game, the way in, the rules (with
 *  the ready-made sets), the clocks, the sound (handoff: RulesForm). Every room setting
 *  comes from the shared list (`ROOM_SETTINGS`); the form reads and writes the new-game
 *  draft directly. */
export function NewGameForm() {
  const { t } = useTranslation();
  const [tab, setTab] = useState<SettingsTab>('game');
  const state = useNewGame();

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <TabStrip tabs={SETTINGS_TABS} tab={tab} onTab={setTab} />
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pr-1">
        {tab === 'game' ? <GameTab /> : null}
        {tab === 'rules' ? <RulesPresetButtons /> : null}
        <RoomSettingsFields
          view={{ mode: 'draft', tab }}
          settings={{
            rules: state.rules,
            password: state.password,
            listed: state.listed,
            voiceLink: state.voiceLink,
          }}
          onChange={state.applySettings}
        />
        {tab === 'time' && state.rules.partialText ? (
          <ReadingPreview
            {...(state.rules.readingSpeed ? { speed: state.rules.readingSpeed } : {})}
          />
        ) : null}
        {tab === 'sound' ? (
          // The device's own set (D-103): the room is given it when the game is created.
          <section className="flex flex-col gap-2" aria-label={t('newGame.soundMap')}>
            <div className="flex flex-col">
              <span className="font-semibold text-fg text-sm">{t('newGame.soundMap')}</span>
              <span className="text-fg-muted text-xs">{t('newGame.soundMapHint')}</span>
            </div>
            <SoundMapEditor />
          </section>
        ) : null}
      </div>
    </div>
  );
}
