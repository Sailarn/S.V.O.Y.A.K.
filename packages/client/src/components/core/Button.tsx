import { cva, type VariantProps } from 'class-variance-authority';
import { type ButtonHTMLAttributes, type ReactNode, useRef } from 'react';
import { Icon, type IconName } from '@/components/core/Icon';
import { ShortcutHint } from '@/components/core/ShortcutHint';
import { cn } from '@/lib/cn';
import { type Shortcut, useShortcut } from '@/lib/shortcuts';

const button = cva(
  [
    'relative inline-flex items-center justify-center gap-2 whitespace-nowrap text-center',
    'cursor-pointer rounded-md border border-transparent font-ui font-semibold',
    'transition-[background-color,border-color,color,transform,box-shadow] duration-(--dur-fast) ease-out',
    'active:not-disabled:translate-y-px active:not-disabled:scale-(--press-scale)',
    'disabled:cursor-not-allowed disabled:opacity-42',
  ],
  {
    variants: {
      variant: {
        primary:
          'bg-accent text-on-accent shadow-[var(--inner-top),var(--shadow-1)] hover:not-disabled:bg-gold-300',
        secondary:
          'bg-surface-3 text-fg border-line shadow-[var(--inner-top)] hover:not-disabled:bg-ink-700 hover:not-disabled:border-line-strong',
        ghost: 'text-fg-secondary hover:not-disabled:bg-white/6 hover:not-disabled:text-fg',
        accept:
          'bg-green-500 text-[#02170C] shadow-[var(--inner-top),var(--shadow-1)] hover:not-disabled:bg-green-400',
        reject:
          'bg-red-500 text-[#FFF0F2] shadow-[var(--inner-top),var(--shadow-1)] hover:not-disabled:bg-red-400',
        danger:
          'bg-[#F2445C14] text-red-300 border-[#F2445C59] hover:not-disabled:bg-[#F2445C24] hover:not-disabled:border-red-400',
      },
      size: {
        sm: 'min-h-9 px-3 text-sm',
        md: 'min-h-11 px-4 text-base',
        lg: 'min-h-14 px-6 text-md',
        xl: 'min-h-18 rounded-lg px-8 font-display text-lg tracking-display',
      },
      block: { true: 'flex w-full', false: '' },
    },
    defaultVariants: { variant: 'secondary', size: 'md', block: false },
  },
);

export interface ButtonProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'>,
    VariantProps<typeof button> {
  icon?: IconName;
  iconEnd?: IconName;
  /** The key that presses it on a computer, while it is on screen and enabled. */
  shortcut?: Shortcut;
  children?: ReactNode;
}

/** The button's look on something that is not a button — a link that leaves the game. */
export function buttonClasses(variants: VariantProps<typeof button> = {}): string {
  return button(variants);
}

/** The one button. `accept` and `reject` are reserved for the host's judgement. */
export function Button({
  variant,
  size = 'md',
  block,
  icon,
  iconEnd,
  shortcut,
  children,
  className,
  ...rest
}: ButtonProps) {
  const glyph = size === 'xl' ? 24 : size === 'sm' ? 16 : 18;
  const element = useRef<HTMLButtonElement>(null);
  // A real click, so the key does exactly what the button does, and nothing when it can't.
  useShortcut(shortcut, () => element.current?.click(), !rest.disabled);

  return (
    <button
      ref={element}
      type="button"
      className={cn(button({ variant, size, block }), className)}
      {...rest}
    >
      {icon ? <Icon name={icon} size={glyph} /> : null}
      {children}
      {iconEnd ? <Icon name={iconEnd} size={size === 'sm' ? 16 : 18} /> : null}
      {shortcut ? <ShortcutHint shortcut={shortcut} /> : null}
    </button>
  );
}
