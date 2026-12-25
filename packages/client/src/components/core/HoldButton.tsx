import type { VariantProps } from 'class-variance-authority';
import type { KeyboardEvent, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { buttonClasses } from '@/components/core/Button';
import { HOLD_MS, useHold } from '@/components/core/useHold';
import { cn } from '@/lib/cn';
import type { Shortcut } from '@/lib/keyBindings';
import { useShortcut } from '@/lib/shortcuts';

const PRESS_KEYS: readonly string[] = ['Enter', ' '];

/** A button that cuts somebody off (D-237): outlined in gold, and pressed by holding it while
 *  it fills. Letting go before it is full does nothing but say so. */
export function HoldButton({
  onHeld,
  size = 'lg',
  block = false,
  disabled = false,
  shortcut,
  label,
  title,
  className,
  children,
}: {
  onHeld: () => void;
  size?: VariantProps<typeof buttonClasses>['size'];
  block?: boolean;
  disabled?: boolean;
  /** The action whose key holds it on a computer, the same way. */
  shortcut?: Shortcut;
  /** Its name for a screen reader, when the words on it are not enough. */
  label?: string;
  /** What holding it does, shown on pointing at it. */
  title?: string;
  className?: string;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const { state, press, letGo } = useHold(onHeld, !disabled);
  const holding = state === 'holding';
  useShortcut(shortcut, press, !disabled);

  const onKeyDown = (event: KeyboardEvent) => {
    if (!PRESS_KEYS.includes(event.key)) return;
    event.preventDefault();
    if (!event.repeat) press();
  };

  return (
    <button
      type="button"
      disabled={disabled}
      title={title ?? t('hold.title')}
      {...(label ? { 'aria-label': label } : {})}
      onPointerDown={(event) => {
        if (event.button === 0) press();
      }}
      onPointerUp={letGo}
      onPointerLeave={letGo}
      onPointerCancel={letGo}
      onBlur={letGo}
      onKeyDown={onKeyDown}
      onKeyUp={letGo}
      // A long touch would otherwise open the phone's own menu over it.
      onContextMenu={(event) => event.preventDefault()}
      className={cn(
        buttonClasses({ variant: 'outline', size, block }),
        'touch-none select-none overflow-hidden [-webkit-touch-callout:none]',
        className,
      )}
    >
      <span
        aria-hidden
        className={cn(
          'absolute inset-0 origin-left bg-accent/35 transition-transform ease-linear',
          holding ? 'scale-x-100' : 'scale-x-0',
        )}
        style={{ transitionDuration: `${holding ? HOLD_MS : 150}ms` }}
      />
      <span className="relative">{state === 'letGo' ? t('hold.hint') : children}</span>
    </button>
  );
}
