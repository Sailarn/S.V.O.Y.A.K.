import { cva, type VariantProps } from 'class-variance-authority';
import type { HTMLAttributes } from 'react';
import { Icon } from '@/components/core/Icon';
import { cn } from '@/lib/cn';

const avatar = cva(
  'inline-flex shrink-0 items-center justify-center overflow-hidden border border-line-subtle bg-surface-3 text-fg-muted',
  {
    variants: {
      size: {
        sm: 'size-7 rounded-sm',
        md: 'size-10 rounded-md',
        lg: 'size-16 rounded-lg',
        xl: 'size-26 rounded-lg',
        fluid: 'aspect-square h-auto w-full rounded-md',
      },
      shape: { square: '', circle: 'rounded-full' },
      tone: { host: 'border-[#3ADCEA59] text-cyan-300', you: 'border-[#FFC53D66] text-gold-300' },
    },
    defaultVariants: { size: 'md', shape: 'square' },
  },
);

const GLYPH_SIZE = { sm: 20, md: 28, lg: 44, xl: 72, fluid: 48 } as const;

export interface AvatarProps extends HTMLAttributes<HTMLSpanElement>, VariantProps<typeof avatar> {
  /** Image URL or data URL. Omit for the neutral glyph, which is a normal state. */
  src?: string | null;
  /** Used for the picture's alt text. */
  alt?: string;
}

export function Avatar({ src, alt, size = 'md', shape, tone, className, ...rest }: AvatarProps) {
  return (
    <span className={cn(avatar({ size, shape, tone }), className)} {...rest}>
      {src ? (
        <img src={src} alt={alt ?? ''} className="block size-full object-cover" />
      ) : (
        <Icon name="user" size={GLYPH_SIZE[size ?? 'md']} />
      )}
    </span>
  );
}
