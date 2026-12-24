import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { IconButton } from '@/components/core/IconButton';
import { cn } from '@/lib/cn';

/** Where a message is typed, and sent with Enter or the button. */
export function ChatField({ onSay }: { onSay: (text: string) => void }) {
  const { t } = useTranslation();
  const [text, setText] = useState('');

  return (
    <form
      className="flex shrink-0 items-center gap-2 border-t border-line-subtle p-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (text.trim() === '') return;
        onSay(text.trim());
        setText('');
      }}
    >
      <input
        value={text}
        maxLength={300}
        placeholder={t('chat.placeholder')}
        aria-label={t('chat.placeholder')}
        onChange={(event) => setText(event.target.value)}
        // iOS scrolls the page to the field for its keyboard and may leave it there.
        onBlur={() => window.scrollTo(0, 0)}
        className={cn(
          // Anything under 16px makes iOS Safari zoom the whole page the moment it is tapped.
          'min-h-11 min-w-0 flex-1 rounded-sm border border-line bg-sunken px-2 text-base text-fg',
          'placeholder:text-fg-muted focus-visible:border-line-strong focus-visible:outline-none',
        )}
      />
      <IconButton icon="send" label={t('chat.send')} variant="solid" size="sm" type="submit" />
    </form>
  );
}
