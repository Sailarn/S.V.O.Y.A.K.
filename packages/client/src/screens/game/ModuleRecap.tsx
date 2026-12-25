import type { RecapLine } from '@svoyak/protocol';
import type { ContentItem } from '@svoyak/siq';
import { useTranslation } from 'react-i18next';
import { PromptItem } from '@/screens/game/PromptItem';

/** A file of the pack as the content item it would be in a question. */
const packItem = (kind: 'image' | 'audio', value: string): ContentItem => ({
  kind,
  value,
  source: 'pack',
  placement: 'screen',
  waitForFinish: true,
});

/** What a module says was played in its cell (D-240), line by line, each with its answer. */
export function ModuleRecap({ packId, lines }: { packId: string; lines: RecapLine[] }) {
  const { t } = useTranslation();
  if (lines.length === 0) {
    return (
      <p className="flex flex-1 items-center justify-center text-center text-fg-muted text-sm">
        {t('finished.noRecap')}
      </p>
    );
  }
  return (
    <ol className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto">
      {lines.map(({ text, answer, picture, sound }, index) => (
        <li
          // The module's own finished list, never reordered.
          // biome-ignore lint/suspicious/noArrayIndexKey: see above.
          key={index}
          className="flex flex-col items-start gap-2 rounded-md bg-surface-2 px-3 py-2 text-sm"
        >
          {text ? <span className="whitespace-pre-line break-words text-fg">{text}</span> : null}
          {picture ? (
            <div className="h-48 max-w-full">
              <PromptItem packId={packId} item={packItem('image', picture)} />
            </div>
          ) : null}
          {sound ? <PromptItem packId={packId} item={packItem('audio', sound)} /> : null}
          {answer ? (
            <span className="whitespace-pre-line break-words font-semibold text-gold-400">
              {answer}
            </span>
          ) : null}
        </li>
      ))}
    </ol>
  );
}
