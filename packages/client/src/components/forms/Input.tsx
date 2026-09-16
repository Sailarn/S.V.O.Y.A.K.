import { type InputHTMLAttributes, useId } from 'react';
import { Icon, type IconName } from '@/components/core/Icon';
import { cn } from '@/lib/cn';

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> {
  label?: string;
  /** Helper text under the field; suppressed when `error` is set. */
  hint?: string;
  /** Error message; also turns the border red. */
  error?: string;
  icon?: IconName;
  /** `lg` (56px) for a field someone types into on a phone under time pressure. */
  size?: 'md' | 'lg';
}

export function Input({
  label,
  hint,
  error,
  icon,
  size = 'md',
  id,
  disabled,
  className,
  ...rest
}: InputProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const hintId = `${fieldId}-hint`;
  return (
    <div className={cn('flex flex-col gap-2', className)}>
      {label ? (
        <label htmlFor={fieldId} className="font-ui text-xs/[1.2] font-semibold text-fg-secondary">
          {label}
        </label>
      ) : null}
      <div
        className={cn(
          'flex items-center gap-2 rounded-md border border-line bg-sunken px-3 text-fg-muted',
          'transition-[border-color,background-color] duration-(--dur-fast) ease-out',
          'focus-within:border-(--focus-ring) focus-within:shadow-[var(--ring-focus)]',
          size === 'lg' ? 'min-h-14' : 'min-h-11',
          error && 'border-red-400',
          disabled && 'opacity-50',
        )}
      >
        {icon ? <Icon name={icon} size={18} /> : null}
        <input
          id={fieldId}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={error || hint ? hintId : undefined}
          className={cn(
            // The field's own focus ring belongs to the wrapper, so the input itself
            // never draws a second one inside it.
            'min-w-0 flex-1 border-0 bg-transparent py-2 text-fg outline-none focus-visible:shadow-none placeholder:text-fg-disabled',
            size === 'lg' ? 'text-md' : 'text-base',
          )}
          {...rest}
        />
      </div>
      {error || hint ? (
        <span id={hintId} className={cn('text-xs', error ? 'text-red-300' : 'text-fg-muted')}>
          {error ?? hint}
        </span>
      ) : null}
    </div>
  );
}
