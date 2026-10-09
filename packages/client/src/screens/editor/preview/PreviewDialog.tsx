import type { ContentItem } from '@svoyak/siq';
import { type ItemPath, itemAt, questionModel, themeQuestionOf } from '@svoyak/siq/document';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { IconButton } from '@/components/core/IconButton';
import { MediaSourceProvider } from '@/lib/media/mediaSource';
import { useEscapeKey } from '@/lib/useEscapeKey';
import { packEntryOf } from '@/net/packs';
import { usePack } from '@/screens/editor/packEditing';
import { previewPhases, previewReveal } from '@/screens/editor/preview/previewModel';
import { AnswerOptions } from '@/screens/game/AnswerOptions';
import { AnswerScreen } from '@/screens/game/AnswerScreen';
import { PromptList } from '@/screens/game/PromptList';

/** The preview reads its files from the editor's own pack, not from any server's. */
const PREVIEW_PACK = 'preview';

/** The question's files as page addresses, for as long as the preview is open. */
function usePreviewMedia(items: readonly ContentItem[]): ReadonlyMap<string, string> | null {
  const { media } = usePack();
  const entries = useMemo(
    () => [...new Set(items.map(packEntryOf).filter((entry) => entry !== null))],
    [items],
  );
  const [urls, setUrls] = useState<ReadonlyMap<string, string> | null>(null);
  useEffect(() => {
    let current = true;
    const made: string[] = [];
    void Promise.all(
      entries.map(async (entry) => {
        const file = await media.file(entry);
        const url = file ? URL.createObjectURL(file) : '';
        if (url) made.push(url);
        return [entry, url] as const;
      }),
    ).then((pairs) => {
      if (current) setUrls(new Map(pairs));
    });
    return () => {
      current = false;
      for (const url of made) URL.revokeObjectURL(url);
    };
  }, [entries, media]);
  return urls;
}

/** D-115: a question as the players' screen shows it — its content step by step, the time
 *  to answer, the answer — moved on with one «Далі». Buttons are drawn and do nothing. */
export function PreviewDialog({
  path,
  theme,
  onClose,
}: {
  path: ItemPath;
  theme: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { document } = usePack();
  const element = itemAt(document, path);
  const themeElement = itemAt(document, path.slice(0, 2));
  const themeQuestion = themeElement ? themeQuestionOf(themeElement) : '';
  const question = useMemo(
    () => (element ? questionModel(element, themeQuestion) : null),
    [element, themeQuestion],
  );
  const phases = useMemo(() => (question ? previewPhases(question) : []), [question]);
  const [at, setAt] = useState(0);
  const items = useMemo(
    () =>
      question
        ? [
            ...question.prompt,
            ...question.answerContent,
            ...(question.options ?? []).flatMap((option) => option.content),
          ]
        : [],
    [question],
  );
  const urls = usePreviewMedia(items);
  useEscapeKey(onClose);
  const phase = phases[at];
  if (!question || !phase) return null;
  const { reveal, ring } = previewReveal(question);
  const picture = question.prompt.find((item) => item.kind === 'image');
  const pictureEntry = picture ? packEntryOf(picture) : null;
  const step = phase.kind === 'question' ? phase.step : Math.max(0, phases.length - 3);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('editor.preview.title')}
      className="fixed inset-0 z-50 flex flex-col bg-room bg-(image:--bg-glow) text-fg"
    >
      <div className="flex shrink-0 items-center gap-3 border-line-subtle border-b px-4 py-2">
        <span className="font-semibold text-fg-secondary text-sm">{t('editor.preview.title')}</span>
        <span className="font-mono text-fg-muted text-xs">
          {t('editor.preview.position', { current: at + 1, total: phases.length })}
        </span>
        <span className="text-fg-muted text-xs">{t('editor.preview.inert')}</span>
        <span className="flex-1" />
        <Button
          variant="primary"
          size="sm"
          iconEnd="arrow-right"
          disabled={at >= phases.length - 1}
          onClick={() => setAt((was) => Math.min(was + 1, phases.length - 1))}
        >
          {t('editor.preview.next')}
        </Button>
        <IconButton
          icon="x"
          size="sm"
          variant="quiet"
          label={t('editor.preview.close')}
          onClick={onClose}
        />
      </div>
      {urls === null ? (
        <p className="m-auto text-fg-muted">{t('editor.preview.loading')}</p>
      ) : (
        <MediaSourceProvider source={(_pack, entry) => urls.get(entry) ?? ''}>
          <div className="mx-auto flex min-h-0 w-full max-w-5xl flex-1 flex-col gap-3 p-6">
            <div className="flex shrink-0 items-center gap-3 border-line-subtle border-b pb-2">
              <span className="flex-1 truncate font-bold font-ui text-fg-secondary text-sm uppercase tracking-wide">
                {theme}
              </span>
              <span className="font-bold font-mono text-2xl text-gold-400 tabular-nums">
                {question.price}
              </span>
            </div>
            {phase.kind === 'answer' ? (
              <div className="flex min-h-0 flex-1 overflow-y-auto p-2">
                <AnswerScreen
                  packId={PREVIEW_PACK}
                  reveal={reveal}
                  options={question.options}
                  answeredRight={false}
                  {...(ring && pictureEntry
                    ? { point: { url: urls.get(pictureEntry) ?? '', markers: [], ring } }
                    : {})}
                />
              </div>
            ) : (
              // Centred while it fits; taller, it starts at the top and scrolls, as the game does.
              <div className="flex min-h-0 flex-1 flex-col items-center justify-center-safe gap-4 overflow-y-auto p-2 text-center">
                <PromptList
                  packId={PREVIEW_PACK}
                  prompt={question.prompt}
                  step={step}
                  withOptions={Boolean(question.options)}
                />
                {question.options ? (
                  <AnswerOptions
                    packId={PREVIEW_PACK}
                    options={question.options}
                    correctLabels={[]}
                    wrongLabels={[]}
                    interactive={false}
                    onSelect={() => undefined}
                  />
                ) : null}
              </div>
            )}
            {phase.kind === 'timer' ? (
              <div className="flex shrink-0 flex-col items-center gap-2">
                <span className="text-fg-secondary text-sm">
                  {question.answerSeconds
                    ? t('editor.preview.timer', { seconds: question.answerSeconds })
                    : t('editor.preview.timerRules')}
                </span>
                <Button variant="primary" size="xl" disabled>
                  {t('board.buzz.armed')}
                </Button>
              </div>
            ) : null}
          </div>
        </MediaSourceProvider>
      )}
    </div>
  );
}
