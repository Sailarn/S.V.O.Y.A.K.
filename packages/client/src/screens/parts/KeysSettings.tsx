import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { FormRow } from '@/components/forms/FormRow';
import { SHORTCUTS, type Shortcut } from '@/lib/keyBindings';
import { useKeys } from '@/state/keys';

const CANCEL_CODE = 'Escape';

/** How a key reads on its button: the character it types, not its code. */
const KEY_NAMES: Record<string, string> = {
  ArrowRight: '→',
  ArrowLeft: '←',
  ArrowUp: '↑',
  ArrowDown: '↓',
  Slash: '/',
  Backslash: '\\',
  Equal: '=',
  Minus: '−',
  Comma: ',',
  Period: '.',
  Semicolon: ';',
  Quote: "'",
  Backquote: '`',
  BracketLeft: '[',
  BracketRight: ']',
  NumpadAdd: 'Num +',
  NumpadSubtract: 'Num −',
  NumpadMultiply: 'Num *',
  NumpadDivide: 'Num /',
  NumpadEnter: 'Num Enter',
};

export function keyName(code: string, space: string): string {
  if (code === 'Space') return space;
  const named = KEY_NAMES[code];
  if (named) return named;
  const letter = /^(?:Key|Digit)(.+)$/.exec(code)?.[1];
  if (letter) return letter;
  const numpad = /^Numpad(\d)$/.exec(code)?.[1];
  return numpad ? `Num ${numpad}` : code;
}

/** SIGame's «Keys» (D-179): each of the game's actions with its key on this computer —
 *  press the key's button, then the new key; Esc changes nothing. */
export function KeysSettings() {
  const { t } = useTranslation();
  const { keys, bind, resetKeys } = useKeys();
  const [waiting, setWaiting] = useState<Shortcut | null>(null);

  useEffect(() => {
    if (waiting === null) return;
    const take = (event: KeyboardEvent) => {
      event.preventDefault();
      if (event.code !== CANCEL_CODE) bind(waiting, event.code);
      setWaiting(null);
    };
    document.addEventListener('keydown', take);
    return () => document.removeEventListener('keydown', take);
  }, [waiting, bind]);

  return (
    <section className="flex flex-col gap-3 border-line border-t pt-3">
      <div className="flex items-center gap-2">
        <h2 className="flex-1 font-semibold text-sm">{t('keys.title')}</h2>
        <Button variant="ghost" size="sm" icon="undo" onClick={resetKeys}>
          {t('keys.defaults')}
        </Button>
      </div>
      <p className="text-fg-muted text-sm">{t('keys.hint')}</p>
      {SHORTCUTS.map((action) => (
        <FormRow key={action} label={t(`keys.action.${action}`)} control="fit">
          <Button
            size="sm"
            className="min-w-28 font-mono"
            aria-pressed={waiting === action}
            onClick={() => setWaiting(waiting === action ? null : action)}
          >
            {waiting === action
              ? t('keys.press')
              : keys[action].map((code) => keyName(code, t('keys.space'))).join(' / ') ||
                t('keys.none')}
          </Button>
        </FormRow>
      ))}
    </section>
  );
}
