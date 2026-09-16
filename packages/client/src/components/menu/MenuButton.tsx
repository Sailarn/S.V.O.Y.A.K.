import { cva, type VariantProps } from 'class-variance-authority';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Icon, type IconName } from '@/components/core/Icon';
import { cn } from '@/lib/cn';

const menuButton = cva(
  [
    '@container flex w-full cursor-pointer items-center justify-center gap-3 px-6',
    'min-h-[clamp(48px,7vh,68px)] rounded-md border shadow-[var(--inner-top)]',
    // Scale to fit, never wrap: a wrapped label changes the row's height.
    'font-display font-semibold tracking-display whitespace-nowrap uppercase text-[clamp(14px,4.2cqw,30px)]',
    'transition-[background-color,border-color,transform] duration-(--dur-fast) ease-out',
    'active:not-disabled:scale-(--press-scale) disabled:cursor-not-allowed disabled:opacity-42',
  ],
  {
    variants: {
      variant: {
        default: [
          'border-(--menu-border) bg-(--menu-bg) text-fg [text-shadow:0_2px_4px_#05070B80]',
          'hover:not-disabled:bg-(--menu-bg-hover) hover:not-disabled:border-(--menu-border-hover)',
        ],
        primary: 'border-transparent bg-accent text-on-accent hover:not-disabled:bg-gold-300',
      },
    },
    defaultVariants: { variant: 'default' },
  },
);

export interface MenuButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof menuButton> {
  icon?: IconName;
  children?: ReactNode;
}

/** Full-width entry-menu action: a destination, not a form control. */
export function MenuButton({ variant, icon, children, className, ...rest }: MenuButtonProps) {
  return (
    <button type="button" className={cn(menuButton({ variant }), className)} {...rest}>
      {icon ? <Icon name={icon} size={22} /> : null}
      {children}
    </button>
  );
}

/** Centred stack of MenuButtons. */
export function Menu({ children, className }: { children?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex w-full flex-col gap-2 desk:max-w-190 phone:max-w-100', className)}>
      {children}
    </div>
  );
}
