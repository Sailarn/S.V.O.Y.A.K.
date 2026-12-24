import { cn } from '@/lib/cn';

/** A choice among a few, as a row of buttons with the chosen one outlined. */
export function Choice<Value extends string | number>({
  options,
  value,
  label,
  onChange,
}: {
  options: { value: Value; label: string }[];
  value: Value | null;
  label: string;
  onChange: (value: Value) => void;
}) {
  return (
    <fieldset aria-label={label} className="m-0 flex flex-wrap gap-1 border-0 p-0">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={cn(
            'min-w-0 flex-1 cursor-pointer truncate rounded-sm border px-2 py-1.5 text-sm',
            value === option.value
              ? 'border-accent text-fg'
              : 'border-line-subtle text-fg-secondary hover:border-line-strong',
          )}
        >
          {option.label}
        </button>
      ))}
    </fieldset>
  );
}
