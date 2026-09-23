import type { GameRules, LiveRules } from '@svoyak/protocol';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FormRow } from '@/components/forms/FormRow';
import { Slider } from '@/components/forms/Slider';
import { Switch } from '@/components/forms/Switch';
import { FALSE_START_SECONDS } from '@/state/newGame';

/** The false-start rule, changed mid-game (D-69): on or off, and how long an early press
 *  locks the button. The seconds are sent when the slider is let go — every step of a drag
 *  would be a feed line of its own. */
export function FalseStartSettings({
  rules,
  onChange,
}: {
  rules: GameRules;
  onChange: (rules: Partial<LiveRules>) => void;
}) {
  const { t } = useTranslation();
  const [seconds, setSeconds] = useState(rules.falseStartSeconds);
  const commitSeconds = () => {
    if (seconds !== rules.falseStartSeconds) onChange({ falseStartSeconds: seconds });
  };

  return (
    <div className="flex flex-col gap-3">
      <FormRow label={t('newGame.falseStart')} hint={t('newGame.falseStartHint')} control="fit">
        <Switch
          checked={rules.falseStart}
          label={rules.falseStart ? t('newGame.on') : t('newGame.off')}
          onChange={(falseStart) => onChange({ falseStart })}
        />
      </FormRow>
      {rules.falseStart ? (
        <FormRow label={t('newGame.falseStartSeconds')}>
          <Slider
            value={seconds}
            min={FALSE_START_SECONDS.min}
            max={FALSE_START_SECONDS.max}
            step={FALSE_START_SECONDS.step}
            suffix={t('newGame.seconds')}
            aria-label={t('newGame.falseStartSeconds')}
            onChange={(event) => setSeconds(Number(event.target.value))}
            onPointerUp={commitSeconds}
            onKeyUp={commitSeconds}
            onBlur={commitSeconds}
          />
        </FormRow>
      ) : null}
    </div>
  );
}
