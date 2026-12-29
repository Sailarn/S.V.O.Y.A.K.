import type { ItemPath } from '@svoyak/siq/document';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { IconButton } from '@/components/core/IconButton';
import { MediaSourceProvider } from '@/lib/media/mediaSource';
import { useEscapeKey } from '@/lib/useEscapeKey';
import { serverNow } from '@/net/connection';
import { usePack } from '@/screens/editor/packEditing';
import { PreviewStage } from '@/screens/editor/preview/PreviewStage';
import { PREVIEW_SEATS } from '@/screens/editor/preview/previewGame';
import { type PreviewPack, previewPack } from '@/screens/editor/preview/previewPack';
import { PreviewTable } from '@/screens/editor/preview/previewTable';
import { usePreviewMedia } from '@/screens/editor/preview/usePreviewMedia';
import { LookAs } from '@/screens/parts/LookAs';

/** The host's screen in «Look as», where a player's is its seat number. It is shown first. */
const HOST = 'host';

/** The question's table, and a fresh one each time it starts over. What a game does by the
 *  clock happens by itself while it is on the screen. */
function usePreviewTable(preview: PreviewPack) {
  const [{ table, run }, setPlayed] = useState(() => ({
    table: new PreviewTable(preview, serverNow),
    run: 0,
  }));
  const move = useSyncExternalStore(table.subscribe, table.waitingFor);
  useEffect(() => {
    if (move === null || move.afterMs === null) return;
    const timer = setTimeout(table.next, move.afterMs);
    return () => clearTimeout(timer);
  }, [table, move]);
  const restart = () =>
    setPlayed((last) => ({ table: new PreviewTable(preview, serverNow), run: last.run + 1 }));
  return { table, run, over: move === null, restart };
}

function PreviewPlay({ preview, onClose }: { preview: PreviewPack; onClose: () => void }) {
  const { t } = useTranslation();
  const { table, run, over, restart } = usePreviewTable(preview);
  const [screen, setScreen] = useState<number | typeof HOST>(HOST);
  const seat = screen === HOST ? null : screen;
  const urls = usePreviewMedia(preview.question);
  const nameOf = (each: number) => t('moduleTest.player', { seat: each });

  return (
    <>
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-line-subtle border-b px-4 py-2">
        <span className="font-semibold text-fg-secondary text-sm">{t('editor.preview.title')}</span>
        <span className="mr-3 text-fg-muted text-xs">{t('editor.preview.how')}</span>
        <LookAs
          screens={[
            { id: HOST, title: t('join.role.host') },
            ...PREVIEW_SEATS.map((each) => ({ id: each, title: nameOf(each) })),
          ]}
          chosen={screen}
          onChoose={setScreen}
        />
        <span className="flex-1" />
        <Button size="sm" variant="ghost" icon="refresh-cw" onClick={restart}>
          {t('editor.preview.restart')}
        </Button>
        <Button
          variant="primary"
          size="sm"
          iconEnd="arrow-right"
          disabled={over || urls === null}
          onClick={table.next}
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
          <PreviewStage
            // Another player's screen, or the question over again, starts as its own.
            key={`${run}:${screen}`}
            room={table.viewOf(seat, nameOf)}
            seat={seat}
            hostCommands={table.hostCommands}
            onMediaEnded={table.mediaEnded}
          />
        </MediaSourceProvider>
      )}
    </>
  );
}

/** A question as a game shows it (D-242), on the host's screen or a player's: announced, given
 *  away or bid for, shown step by step, timed, and answered at random. */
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
  const preview = useMemo(() => previewPack(document, path, theme), [document, path, theme]);
  useEscapeKey(onClose);
  if (!preview) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('editor.preview.title')}
      className="fixed inset-0 z-50 flex flex-col bg-room bg-(image:--bg-glow) text-fg"
    >
      <PreviewPlay preview={preview} onClose={onClose} />
    </div>
  );
}
