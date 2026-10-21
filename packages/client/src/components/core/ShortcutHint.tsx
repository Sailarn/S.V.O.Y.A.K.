import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';
import { SHORTCUTS, type Shortcut, WORD_HINT } from '@/lib/shortcuts';

/** The key that presses a button, on its face — on a computer only: a phone has no keys. */
export function ShortcutHint({ shortcut, className }: { shortcut: Shortcut; className?: string }) {
  const { t } = useTranslation();
  const hint = SHORTCUTS[shortcut].hint;

  return (
    // Out of the button's name: a screen reader says what it does, not which key.
    <kbd
      aria-hidden
      className={cn(
        'rounded-xs border border-current/30 px-1.5 py-px font-mono text-2xs font-normal leading-none tracking-normal opacity-70 phone:hidden',
        className,
      )}
    >
      {hint === WORD_HINT ? t('keys.space') : hint}
    </kbd>
  );
}
