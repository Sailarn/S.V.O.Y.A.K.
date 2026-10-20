import { cn } from '@/lib/cn';

export interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Says what the current position means, so the state is readable without colour. */
  label: string;
  /** What it switches, for a screen reader, when the row's own label names it out of
   *  the switch's reach (a form row). */
  name?: string;
  disabled?: boolean;
  className?: string;
}

export function Switch({
  checked,
  onChange,
  label,
  name,
  disabled = false,
  className,
}: SwitchProps) {
  return (
    <label
      className={cn(
        // `relative` keeps the hidden checkbox inside the switch: placed anywhere else, focusing
        // it on a tap scrolls whatever it landed in, the whole screen included.
        'relative inline-flex min-h-11 cursor-pointer items-center gap-3 text-sm',
        disabled && 'cursor-not-allowed opacity-50',
        className,
      )}
    >
      <input
        type="checkbox"
        role="switch"
        aria-checked={checked}
        {...(name ? { 'aria-label': name } : {})}
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className="peer absolute size-px opacity-0"
      />
      <span
        className={cn(
          'flex h-[30px] w-13 shrink-0 rounded-full border border-line p-[3px] transition-colors duration-(--dur-base) ease-out',
          checked ? 'border-[#35D07E66] bg-[var(--green-600)]' : 'bg-ink-700',
          'peer-focus-visible:shadow-[var(--ring-focus)]',
        )}
      >
        <span
          className={cn(
            'size-[22px] rounded-full shadow-1 transition-[transform,background-color] duration-(--dur-base) ease-out',
            checked ? 'translate-x-[22px] bg-ink-000' : 'bg-ink-300',
          )}
        />
      </span>
      {label}
    </label>
  );
}
