import { folderFor } from '@svoyak/siq';
import { type ItemPath, moduleCellOf, priceOf, type XmlElement } from '@svoyak/siq/document';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { IconButton } from '@/components/core/IconButton';
import { useEscapeKey } from '@/lib/useEscapeKey';
import { useItem, usePack } from '@/screens/editor/packEditing';
import { usePackModule } from '@/screens/editor/usePackModule';
import { ModuleTable } from '@/screens/modules/ModuleTable';
import { TableEvents, useTableEvents } from '@/screens/modules/TableEvents';

/** One play of the cell: its module cell and price as they stand now. */
function runOf(question: XmlElement | undefined, id: number) {
  return {
    id,
    cell: question ? moduleCellOf(question) : null,
    price: question ? priceOf(question) : 0,
  };
}

/** A module cell as the players will see it (D-115, D-155): the test table of «Тест модуля»,
 *  played with this cell's own content, settings and price. The cell is taken as it stood when
 *  the preview opened; «Почати знову» takes it afresh. */
export function ModulePreviewDialog({ path, onClose }: { path: ItemPath; onClose: () => void }) {
  const { t } = useTranslation();
  const { packId, media } = usePack();
  const packAudio = useCallback(
    (file: string) => media.file(`${folderFor('audio')}/${file}`),
    [media],
  );
  const question = useItem(path);
  const [run, setRun] = useState(() => runOf(question, 0));
  const read = usePackModule(packId, run.cell?.ref ?? null);
  // What the table says — the module's own errors among it — for the author to take to the chat.
  const { events, add: addEvent, clear: clearEvents } = useTableEvents();
  useEscapeKey(onClose);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('editor.preview.title')}
      className="fixed inset-0 z-50 flex flex-col bg-room bg-(image:--bg-glow) text-fg"
    >
      <div className="flex shrink-0 items-center gap-3 border-line-subtle border-b px-4 py-2">
        <span className="font-semibold text-fg-secondary text-sm">{t('editor.preview.title')}</span>
        <span className="flex-1" />
        <Button
          size="sm"
          icon="refresh-cw"
          onClick={() => {
            clearEvents();
            setRun((earlier) => runOf(question, earlier.id + 1));
          }}
        >
          {t('editor.preview.restart')}
        </Button>
        <IconButton
          icon="x"
          size="sm"
          variant="quiet"
          label={t('editor.preview.close')}
          onClick={onClose}
        />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {read === null ? <p className="text-fg-muted">{t('editor.preview.loading')}</p> : null}
        {read && !read.ok && run.cell ? (
          <p className="text-amber-300 text-sm">
            {t('editor.module.broken', { ref: run.cell.ref })}
          </p>
        ) : null}
        {read?.ok && run.cell ? (
          <ModuleTable
            key={run.id}
            bundle={read.bundle}
            content={run.cell.content}
            settings={run.cell.settings}
            price={run.price}
            onEvent={addEvent}
            packAudio={packAudio}
          />
        ) : null}
        <TableEvents events={events} />
      </div>
    </div>
  );
}
