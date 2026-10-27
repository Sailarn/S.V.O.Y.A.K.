import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { Input } from '@/components/forms/Input';
import {
  MAX_PRESET_BYTES,
  MAX_PRESET_NAME,
  type PresetRefusal,
  presetName,
  type RulesPreset,
  readRulesPreset,
  writeRulesPreset,
} from '@/lib/rulesPresetFile';
import { saveFile } from '@/lib/saveFile';
import { KeptPresets } from '@/screens/parts/KeptPresets';
import { rulesAreDefault, useNewGame } from '@/state/newGame';
import { useRulePresets } from '@/state/rulePresets';

const PRESET_FILE_PREFIX = 'svoyak-rules';
const PRESET_EXTENSION = '.json';
const PRESET_TYPE = 'application/json';
/** What may not stand in a file name on any system the file is saved to. */
const UNSAFE_IN_FILE_NAME = /[\\/:*?"<>|\s]+/g;

type Outcome = { ignored: number } | PresetRefusal | null;

/** Under the rules: back to the defaults, and the players and rules kept as a preset (D-174,
 *  D-182) — in a file of the host's own, and in this browser's list, which the presets saved
 *  or loaded here join. Nothing is kept on the server. */
export function RulesPresetButtons() {
  const { t } = useTranslation();
  const { players, rules, resetRules, applyPreset } = useNewGame();
  const remember = useRulePresets((state) => state.remember);
  const fileInput = useRef<HTMLInputElement>(null);
  const [name, setName] = useState('');
  const [outcome, setOutcome] = useState<Outcome>(null);

  const keep = (preset: RulesPreset, fallbackName: string) => {
    const kept = preset.name ?? fallbackName;
    remember({ name: kept, preset: { ...preset, name: kept } });
  };
  const load = async (file: File) => {
    const read = file.size > MAX_PRESET_BYTES ? 'notAPreset' : readRulesPreset(await file.text());
    if (typeof read === 'string') {
      setOutcome(read);
      return;
    }
    applyPreset(read.preset);
    keep(
      read.preset,
      presetName(file.name.replace(/\.json$/i, '')) ?? t('newGame.preset.untitled'),
    );
    setOutcome({ ignored: read.ignored });
  };
  const save = () => {
    const text = writeRulesPreset({ name, players, rules });
    const read = readRulesPreset(text);
    if (typeof read !== 'string') keep(read.preset, t('newGame.preset.untitled'));
    const suffix = presetName(name)?.replace(UNSAFE_IN_FILE_NAME, '-');
    const fileName = `${PRESET_FILE_PREFIX}${suffix ? `-${suffix}` : ''}${PRESET_EXTENSION}`;
    saveFile(new TextEncoder().encode(text), fileName, PRESET_TYPE);
  };

  return (
    <div className="flex flex-col gap-2">
      <Button
        variant="ghost"
        size="sm"
        icon="undo"
        className="self-start"
        disabled={rulesAreDefault(rules)}
        onClick={() => {
          setOutcome(null);
          resetRules();
        }}
      >
        {t('newGame.defaults')}
      </Button>
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-48 flex-1">
          <Input
            label={t('newGame.preset.name')}
            placeholder={t('newGame.preset.namePlaceholder')}
            value={name}
            maxLength={MAX_PRESET_NAME}
            onChange={(event) => setName(event.target.value)}
          />
        </div>
        <Button size="sm" icon="download" onClick={save}>
          {t('newGame.preset.save')}
        </Button>
        <Button size="sm" icon="upload" onClick={() => fileInput.current?.click()}>
          {t('newGame.preset.load')}
        </Button>
      </div>
      <KeptPresets
        onApply={(preset) => {
          applyPreset(preset);
          setOutcome(null);
        }}
      />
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
