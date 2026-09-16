import type { InputHTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/cn';

export interface SliderProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value'> {
  value: number;
  suffix?: ReactNode;
}

/** Numeric range with its value ahead of the track. */
export function Slider({ value, suffix, className, ...rest }: SliderProps) {
  return (
    <div className={cn('flex w-full min-w-0 items-center gap-3', className)}>
      <span className="min-w-[2.5ch] shrink-0 font-display text-md font-bold tabular-nums text-fg">
        {value}
        {suffix ? (
          <span className="ml-0.5 font-ui text-sm font-normal text-fg-muted">{suffix}</span>
        ) : null}
      </span>
      <input type="range" value={value} className="sv-range" {...rest} />
    </div>
  );
}
