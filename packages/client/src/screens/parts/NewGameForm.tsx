import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { FormRow } from '@/components/forms/FormRow';
import { Input } from '@/components/forms/Input';
import { Slider } from '@/components/forms/Slider';
import { Switch } from '@/components/forms/Switch';
import { SoundMapEditor } from '@/screens/parts/SoundMapEditor';
import { FALSE_START_SECONDS, PLAYER_LIMITS, useNewGame } from '@/state/newGame';

const THINK_SECONDS = { min: 5, max: 60, step: 5 } as const;
const ANSWER_SECONDS = { min: 5, max: 60, step: 5 } as const;

/** The new game's own settings — its name, password and seats, and the rules it is played
 *  by (handoff: RulesForm). Reads and writes the new-game draft directly. */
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
      <Input
        label={t('newGame.password')}
        hint={t('newGame.passwordHint')}
        value={state.password}
        maxLength={40}
        autoComplete="off"
        onChange={(event) => state.setPassword(event.target.value)}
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
      <FormRow label={t('newGame.thinkTime')} hint={t('newGame.thinkTimeHint')}>
        <Slider
          value={state.rules.thinkSeconds}
          min={THINK_SECONDS.min}
          max={THINK_SECONDS.max}
          step={THINK_SECONDS.step}
          suffix={t('newGame.seconds')}
          aria-label={t('newGame.thinkTime')}
          onChange={(event) => state.setRule('thinkSeconds', Number(event.target.value))}
        />
      </FormRow>
      <FormRow label={t('newGame.answerTime')}>
        <Slider
          value={state.rules.answerSeconds}
          min={ANSWER_SECONDS.min}
          max={ANSWER_SECONDS.max}
          step={ANSWER_SECONDS.step}
          suffix={t('newGame.seconds')}
          aria-label={t('newGame.answerTime')}
          onChange={(event) => state.setRule('answerSeconds', Number(event.target.value))}
        />
      </FormRow>
      <FormRow label={t('newGame.falseStart')} hint={t('newGame.falseStartHint')} control="fit">
        <Switch
          checked={state.rules.falseStart}
          label={state.rules.falseStart ? t('newGame.on') : t('newGame.off')}
          onChange={(checked) => state.setRule('falseStart', checked)}
        />
      </FormRow>
      {state.rules.falseStart ? (
        <FormRow label={t('newGame.falseStartSeconds')}>
          <Slider
            value={state.rules.falseStartSeconds}
            min={FALSE_START_SECONDS.min}
            max={FALSE_START_SECONDS.max}
            step={FALSE_START_SECONDS.step}
            suffix={t('newGame.seconds')}
            aria-label={t('newGame.falseStartSeconds')}
            onChange={(event) => state.setRule('falseStartSeconds', Number(event.target.value))}
          />
        </FormRow>
      ) : null}
      <FormRow label={t('newGame.penalty')} hint={t('newGame.penaltyHint')} control="fit">
        <Switch
          checked={state.rules.penalty}
          label={state.rules.penalty ? t('newGame.on') : t('newGame.off')}
          onChange={(checked) => state.setRule('penalty', checked)}
        />
      </FormRow>
      <FormRow label={t('newGame.automatic')} hint={t('newGame.automaticHint')} control="fit">
        <Switch
          checked={state.rules.automatic}
          label={state.rules.automatic ? t('newGame.on') : t('newGame.off')}
          onChange={(checked) => state.setRule('automatic', checked)}
        />
      </FormRow>
      <FormRow
        label={t('newGame.finalForEveryone')}
        hint={t('newGame.finalForEveryoneHint')}
        control="fit"
      >
        <Switch
          checked={state.rules.finalForEveryone}
          label={state.rules.finalForEveryone ? t('newGame.on') : t('newGame.off')}
          onChange={(checked) => state.setRule('finalForEveryone', checked)}
        />
      </FormRow>
      <FormRow
        label={t('newGame.finalAllThemes')}
        hint={t('newGame.finalAllThemesHint')}
        control="fit"
      >
        <Switch
          checked={state.rules.finalAllThemes === true}
          label={state.rules.finalAllThemes ? t('newGame.on') : t('newGame.off')}
          onChange={(checked) => state.setRule('finalAllThemes', checked)}
        />
      </FormRow>
      <FormRow label={t('newGame.autoPause')} hint={t('newGame.autoPauseHint')} control="fit">
        <Switch
          checked={state.rules.autoPause}
          label={state.rules.autoPause ? t('newGame.on') : t('newGame.off')}
          onChange={(checked) => state.setRule('autoPause', checked)}
        />
      </FormRow>
      <FormRow
        label={t('newGame.watchersOnlySound')}
        hint={t('newGame.watchersOnlySoundHint')}
        control="fit"
      >
        <Switch
          checked={state.rules.watchersOnlySound}
          label={state.rules.watchersOnlySound ? t('newGame.on') : t('newGame.off')}
          onChange={(checked) => state.setRule('watchersOnlySound', checked)}
        />
      </FormRow>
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
      <p className="text-sm text-fg-muted">{t('newGame.moreRulesLater')}</p>
    </div>
  );
}
