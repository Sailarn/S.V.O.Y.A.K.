import { useId } from 'react';
import { Icon } from '@/components/core/Icon';
import { LANGUAGES, type Language } from '@/i18n/languages';
import { cn } from '@/lib/cn';

/** Language names stay in their own language, whatever the interface is set to. */
const NAMES: Record<Language, { label: string; short: string }> = {
  uk: { label: 'Українська', short: 'УКР' },
  ru: { label: 'Русский', short: 'РУС' },
  en: { label: 'English', short: 'ENG' },
};

export interface LangSwitchProps {
  value: Language;
  onChange: (language: Language) => void;
  /** Short codes for the app bar; `false` gives full names for a settings row. */
  compact?: boolean;
  /** Accessible name for the picker. */
  label: string;
  className?: string;
}

/** Interface language as chrome, not as a profile field: it sits in the corner of the
 *  screen you are already on. The native picker is deliberate — it is the one control a
 *  person who cannot read the interface must not lose a fight with. */
export function LangSwitch({ value, onChange, compact = true, label, className }: LangSwitchProps) {
  const id = useId();
  const picked = NAMES[value];
  return (
    <label
      htmlFor={id}
      className={cn(
        'relative inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-sm border border-line bg-white/6 text-fg-secondary',
        'hover:border-line-strong hover:bg-white/10 hover:text-fg focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-(--focus-ring)',
        compact ? 'h-7 px-1.5' : 'h-11 px-3',
        className,
      )}
    >
      <Icon name="globe" size={13} />
      <span
        className={cn(
          'pointer-events-none font-ui text-xs font-semibold whitespace-nowrap',
          compact && 'tracking-label',
        )}
      >
        {compact ? picked.short : picked.label}
      </span>
      <Icon name="chevron-down" size={11} className="pointer-events-none" />
      {/* Full-bleed invisible select, so the whole control opens the picker rather than
          just the select's own line box. */}
      <select
        id={id}
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value as Language)}
        className="absolute inset-0 m-0 size-full cursor-pointer appearance-none border-0 p-0 font-[inherit] opacity-0"
      >
        {LANGUAGES.map((code) => (
          <option key={code} value={code} title={NAMES[code].label} className="bg-sunken text-fg">
            {compact ? NAMES[code].short : NAMES[code].label}
          </option>
        ))}
      </select>
    </label>
  );
}
