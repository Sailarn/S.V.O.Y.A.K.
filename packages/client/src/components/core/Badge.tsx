import { cva, type VariantProps } from 'class-variance-authority';
import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/cn';

/** One badge size everywhere: a fixed 22px box, and the dot never changes its height. */
const badge = cva(
  'inline-flex h-[22px] items-center gap-1 rounded-xs border border-transparent px-2 font-ui text-2xs/none font-bold tracking-label whitespace-nowrap uppercase',
  {
    variants: {
      tone: {
        neutral: 'border-line-subtle bg-white/8 text-fg-secondary',
        accent: 'border-[#FFC53D4D] bg-[#FFC53D1F] text-gold-300',
        floor: 'border-[#3ADCEA59] bg-[#3ADCEA1F] text-cyan-300',
        accept: 'border-[#35D07E4D] bg-[#35D07E1F] text-green-300',
        reject: 'border-[#F2445C4D] bg-[#F2445C1F] text-red-300',
        warn: 'border-[#FF9F1C4D] bg-[#FF9F1C1F] text-amber-300',
        offline: 'border-line-subtle bg-white/4 text-fg-muted',
      },
    },
    defaultVariants: { tone: 'neutral' },
  },
);

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badge> {
  dot?: boolean;
  /** Pulsing dot — live or reconnecting only. */
  live?: boolean;
  children?: ReactNode;
}

export function Badge({
  tone,
  dot = false,
  live = false,
  children,
  className,
  ...rest
}: BadgeProps) {
  return (
    <span className={cn(badge({ tone }), className)} {...rest}>
      {dot || live ? (
        <span
          className={cn(
            'size-1.5 shrink-0 rounded-full bg-current',
            live && 'motion-safe:animate-[sv-pulse_1.4s_var(--ease-in-out)_infinite]',
          )}
        />
      ) : null}
      {children}
    </span>
  );
}
