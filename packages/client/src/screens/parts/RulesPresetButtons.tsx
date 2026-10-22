import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import {
  MAX_PRESET_BYTES,
  type PresetRefusal,
  readRulesPreset,
  writeRulesPreset,
} from '@/lib/rulesPresetFile';
import { saveFile } from '@/lib/saveFile';
import { rulesAreDefault, useNewGame } from '@/state/newGame';

const PRESET_FILE_NAME = 'svoyak-rules.json';
const PRESET_TYPE = 'application/json';

type Outcome = { ignored: number } | PresetRefusal | null;

/** Under the rules: back to the defaults, and the players and rules kept in a file of the
 *  host's own, or taken from one (D-174). Nothing is kept on the server. */
export function RulesPresetButtons() {
  const { t } = useTranslation();
  const { players, rules, resetRules, applyPreset } = useNewGame();
  const fileInput = useRef<HTMLInputElement>(null);
  const [outcome, setOutcome] = useState<Outcome>(null);

  const load = async (file: File) => {
    const read = file.size > MAX_PRESET_BYTES ? 'notAPreset' : readRulesPreset(await file.text());
    if (typeof read === 'string') {
      setOutcome(read);
      return;
    }
    applyPreset(read.preset);
    setOutcome({ ignored: read.ignored });
  };
  const save = () => {
    const text = writeRulesPreset({ players, rules });
    saveFile(new TextEncoder().encode(text), PRESET_FILE_NAME, PRESET_TYPE);
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="ghost"
          size="sm"
          icon="undo"
          disabled={rulesAreDefault(rules)}
          onClick={() => {
            setOutcome(null);
            resetRules();
          }}
        >
          {t('newGame.defaults')}
        </Button>
        <Button variant="ghost" size="sm" icon="download" onClick={save}>
          {t('newGame.preset.save')}
        </Button>
        <Button variant="ghost" size="sm" icon="upload" onClick={() => fileInput.current?.click()}>
          {t('newGame.preset.load')}
        </Button>
      </div>
      {outcome === null ? null : <OutcomeLine outcome={outcome} />}
      <input
        ref={fileInput}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) void load(file);
        }}
      />
    </div>
  );
}

function OutcomeLine({ outcome }: { outcome: Exclude<Outcome, null> }) {
  const { t } = useTranslation();
  if (typeof outcome === 'string') {
    return <p className="text-red-300 text-sm">{t(`newGame.preset.${outcome}`)}</p>;
  }
  return (
    <p className="text-green-400 text-sm">
      {outcome.ignored === 0
        ? t('newGame.preset.loaded')
        : t('newGame.preset.loadedIgnoring', { count: outcome.ignored })}
    </p>
  );
}
