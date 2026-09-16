import { cva, type VariantProps } from 'class-variance-authority';
import type { ButtonHTMLAttributes } from 'react';
import { Icon, type IconName } from '@/components/core/Icon';
import { cn } from '@/lib/cn';

const iconButton = cva(
  [
    'group relative inline-flex shrink-0 items-center justify-center',
    'cursor-pointer rounded-sm border border-line-subtle bg-surface-3 text-fg-secondary',
    'transition-[background-color,color,border-color,transform] duration-(--dur-fast) ease-out',
    'hover:not-disabled:bg-ink-700 hover:not-disabled:text-fg hover:not-disabled:border-line-strong',
    'active:not-disabled:scale-(--press-scale) disabled:cursor-not-allowed disabled:opacity-42',
  ],
  {
    variants: {
      size: { sm: 'size-8', md: 'size-11', lg: 'size-14 rounded-lg' },
      variant: {
        default: '',
        quiet:
          'border-transparent bg-transparent hover:not-disabled:bg-white/6 hover:not-disabled:border-transparent',
        solid:
          'border-transparent bg-accent text-on-accent hover:not-disabled:bg-gold-300 hover:not-disabled:text-on-accent',
        danger:
          'border-[#F2445C40] bg-[#F2445C14] text-red-300 hover:not-disabled:bg-[#F2445C29] hover:not-disabled:text-red-300 hover:not-disabled:border-red-400',
        on: 'border-[#3ADCEA66] bg-[#3ADCEA1F] text-floor',
      },
    },
    defaultVariants: { size: 'md', variant: 'default' },
  },
);

export interface IconButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof iconButton> {
  icon: IconName;
  /** Required: it is the accessible name and the tooltip. */
  label: string;
  /** Also show the label under the button on hover and keyboard focus. */
  reveal?: boolean;
  hintSide?: 'down' | 'up';
}

/** Square icon-only control. An icon never carries meaning alone: the label is always
 *  there for a screen reader, and `reveal` puts it on screen too. */
export function IconButton({
  icon,
  label,
  size = 'md',
  variant,
  reveal = false,
  hintSide = 'down',
  className,
  ...rest
}: IconButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={reveal ? undefined : label}
      className={cn(iconButton({ size, variant }), className)}
      {...rest}
    >
      <Icon name={icon} size={size === 'sm' ? 16 : size === 'lg' ? 24 : 20} />
      {reveal ? (
        <span
          className={cn(
            'pointer-events-none absolute left-1/2 z-20 -translate-x-1/2 rounded-sm px-[7px] py-[3px]',
            'border border-line bg-ink-900 font-ui text-[11px]/[1.3] font-semibold whitespace-nowrap text-fg',
            'opacity-0 shadow-2 transition-[opacity,transform] duration-(--dur-fast) ease-out',
            'group-hover:opacity-100 group-focus-visible:opacity-100',
            hintSide === 'up'
              ? 'bottom-[calc(100%+6px)] translate-y-1 group-hover:translate-y-0 group-focus-visible:translate-y-0'
              : 'top-[calc(100%+6px)] -translate-y-1 group-hover:translate-y-0 group-focus-visible:translate-y-0',
          )}
        >
          {label}
        </span>
      ) : null}
    </button>
  );
}
