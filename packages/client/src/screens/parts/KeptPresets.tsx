import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { IconButton } from '@/components/core/IconButton';
import type { RulesPreset } from '@/lib/rulesPresetFile';
import { useRulePresets } from '@/state/rulePresets';

/** The presets this browser has saved or loaded (D-182): a tap puts one in place, ✕ forgets
 *  it here — its file, wherever it was saved, is untouched. */
export function KeptPresets({ onApply }: { onApply: (preset: RulesPreset) => void }) {
  const { t } = useTranslation();
  const { presets, forget } = useRulePresets();
  if (presets.length === 0) return null;

  return (
    <div className="flex flex-col gap-1.5">
      <span className="sv-label">{t('newGame.preset.kept')}</span>
      <ul className="flex flex-wrap gap-1.5">
        {presets.map(({ name, preset }) => (
          <li key={name} className="flex items-center rounded-md border border-line bg-surface-2">
            <Button variant="ghost" size="sm" icon="bookmark" onClick={() => onApply(preset)}>
              {name}
            </Button>
            <IconButton
              icon="x"
              label={t('newGame.preset.forget', { name })}
              variant="quiet"
              size="sm"
              onClick={() => forget(name)}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}
