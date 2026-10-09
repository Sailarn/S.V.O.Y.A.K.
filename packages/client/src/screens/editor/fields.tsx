import type { ItemInfo } from '@svoyak/siq/document';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { Icon } from '@/components/core/Icon';
import { Input } from '@/components/forms/Input';

/** A field that commits on Enter or when it loses focus: the editor records one step per
 *  change, not per key (D-113). `accept` turns what was typed into the value to commit, or
 *  null to put the old one back. Give it `key={value}`, so undo shows through. */
export function CommitField({
  label,
  value,
  onCommit,
  accept = (draft) => draft,
  inputMode,
  className,
}: {
  label: string;
  value: string;
  onCommit: (value: string) => void;
  accept?: (draft: string) => string | null;
  inputMode?: 'numeric' | 'text';
  className?: string;
}) {
  const [draft, setDraft] = useState(value);
  const commit = () => {
    const accepted = accept(draft);
    if (accepted === null) setDraft(value);
    else if (accepted !== value) onCommit(accepted);
  };
  return (
    <Input
      label={label}
      value={draft}
      inputMode={inputMode}
      className={className}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur();
        if (event.key === 'Escape') setDraft(value);
      }}
    />
  );
}

/** A whole number, or null. */
export function wholeNumber(draft: string): string | null {
  const trimmed = draft.trim();
  return /^-?\d+$/.test(trimmed) ? String(Number(trimmed)) : null;
}

/** A text box that commits when it loses focus; Escape puts the old text back. */
export function CommitArea({
  label,
  hint,
  value,
  onCommit,
}: {
  label: string;
  hint?: string;
  value: string;
  onCommit: (value: string) => void;
}) {
  const id = useId();
  const [draft, setDraft] = useState(value);
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="font-semibold font-ui text-fg-secondary text-xs/[1.2]">
        {label}
        {hint ? <span className="ml-2 font-normal text-fg-muted">{hint}</span> : null}
      </label>
      <textarea
        id={id}
        rows={Math.min(8, Math.max(2, draft.split('\n').length))}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => {
          if (draft !== value) onCommit(draft);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') setDraft(value);
        }}
        className="resize-y rounded-md border border-line bg-sunken px-3 py-2 text-fg text-sm outline-none transition-[border-color] duration-(--dur-fast) focus:border-(--focus-ring) focus:shadow-[var(--ring-focus)]"
      />
    </div>
  );
}

function lines(text: string): string[] {
  return text.split('\n');
}

/** A list edited one item per line. */
export function CommitLines({
  label,
  values,
  onCommit,
}: {
  label: string;
  values: readonly string[];
  onCommit: (values: string[]) => void;
}) {
  const { t } = useTranslation();
  const value = values.join('\n');
  return (
    <CommitArea
      key={value}
      label={label}
      hint={t('editor.info.onePerLine')}
      value={value}
      onCommit={(text) => onCommit(lines(text))}
    />
  );
}

/** Authors, sources and comments, on any level of the pack. */
export function InfoFields({
  info,
  onChange,
}: {
  info: ItemInfo;
  onChange: (info: ItemInfo) => void;
}) {
  const { t } = useTranslation();
  return (
    <>
      <CommitLines
        label={t('editor.info.authors')}
        values={info.authors}
        onCommit={(authors) => onChange({ ...info, authors })}
      />
      <CommitLines
        label={t('editor.info.sources')}
        values={info.sources}
        onCommit={(sources) => onChange({ ...info, sources })}
      />
      <CommitArea
        key={info.comments}
        label={t('editor.info.comments')}
        value={info.comments}
        onCommit={(comments) => onChange({ ...info, comments })}
      />
    </>
  );
}

/** A theme's or a round's prices: the first, and the step between them. */
export function PricesForm({
  initial,
  onApply,
}: {
  /** Where the form starts, as both the first price and the step. */
  initial: number;
  onApply: (base: number, step: number) => void;
}) {
  const { t } = useTranslation();
  const [base, setBase] = useState(String(initial));
  const [step, setStep] = useState(String(initial));
  const baseValue = wholeNumber(base);
  const stepValue = wholeNumber(step);
  return (
    <fieldset className="flex flex-col gap-2 border-0 p-0">
      <legend className="mb-2 font-semibold font-ui text-fg-secondary text-xs/[1.2]">
        {t('editor.prices.title')}
      </legend>
      <div className="flex items-end gap-2">
        <Input
          label={t('editor.prices.base')}
          value={base}
          inputMode="numeric"
          className="w-28"
          onChange={(event) => setBase(event.target.value)}
        />
        <Input
          label={t('editor.prices.step')}
          value={step}
          inputMode="numeric"
          className="w-28"
          onChange={(event) => setStep(event.target.value)}
        />
        <Button
          size="sm"
          className="mb-1"
          disabled={baseValue === null || stepValue === null}
          onClick={() => onApply(Number(baseValue), Number(stepValue))}
        >
          {t('editor.prices.apply')}
        </Button>
      </div>
    </fieldset>
  );
}

/** A number with a fraction (`0.25`, `0,25`), or null. */
export function decimalNumber(draft: string): string | null {
  const trimmed = draft.trim().replace(',', '.');
  return /^-?\d+(\.\d+)?$/.test(trimmed) ? String(Number(trimmed)) : null;
}

/** A choice from a short list, with the platform's own picker. */
export function SelectField<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="font-semibold font-ui text-fg-secondary text-xs/[1.2]">
        {label}
      </label>
      <div className="relative">
        <select
          id={id}
          value={value}
          onChange={(event) => {
            const chosen = options.find((option) => option.value === event.target.value);
            if (chosen) onChange(chosen.value);
          }}
          className="min-h-11 w-full appearance-none rounded-md border border-line bg-sunken py-0 pr-10 pl-3 text-fg text-sm outline-none focus:border-(--focus-ring) focus:shadow-[var(--ring-focus)]"
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <Icon
          name="chevron-down"
          size={16}
          className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-fg-muted"
        />
      </div>
    </div>
  );
}
