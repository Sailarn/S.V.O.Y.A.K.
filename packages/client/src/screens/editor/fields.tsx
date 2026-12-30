import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Input } from '@/components/forms/Input';
import { Select } from '@/components/forms/Select';

// The pack's own forms live in their own file; importers of the fields reach them here.
export { InfoFields, PricesForm } from '@/screens/editor/packForms';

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
    // What was typed may come to the value already there: the field shows that, not the typing.
    setDraft(accepted ?? value);
    if (accepted !== null && accepted !== value) onCommit(accepted);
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

/** A number with a fraction (`0.25`, `0,25`), or null. */
export function decimalNumber(draft: string): string | null {
  const trimmed = draft.trim().replace(',', '.');
  return /^-?\d+(\.\d+)?$/.test(trimmed) ? String(Number(trimmed)) : null;
}

/** Takes a number with a fraction, the nearest one allowed when it is past `least` or `most`. */
export function numberWithin(least: number, most: number): (draft: string) => string | null {
  return (draft) => {
    const typed = decimalNumber(draft);
    return typed === null ? null : String(Math.min(most, Math.max(least, Number(typed))));
  };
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
      <Select
        id={id}
        value={value}
        className="self-start"
        onChange={(event) => {
          const chosen = options.find((option) => option.value === event.target.value);
          if (chosen) onChange(chosen.value);
        }}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </Select>
    </div>
  );
}
