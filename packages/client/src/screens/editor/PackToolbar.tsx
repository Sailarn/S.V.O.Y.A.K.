import { outlineOf } from '@svoyak/siq/document';
import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { IconButton } from '@/components/core/IconButton';
import { useCloseOnOutsidePress } from '@/lib/useCloseOnOutsidePress';
import { useEscapeKey } from '@/lib/useEscapeKey';
import { canRedo, canUndo, type EditorPack, useEditor } from '@/state/editor';

/** Save, with Save as under its arrow (SIQuester's save button). */
function SaveButton({ pack, busy }: { pack: EditorPack; busy: boolean }) {
  const { t } = useTranslation();
  const save = useEditor((state) => state.save);
  const saveAs = useEditor((state) => state.saveAs);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const menuRef = useCloseOnOutsidePress<HTMLDivElement>(open, close);
  useEscapeKey(close);

  return (
    <div ref={menuRef} className="relative flex">
      <Button size="sm" icon="save" disabled={busy} onClick={() => void save(pack.id)}>
        {t('editor.save')}
      </Button>
      <IconButton
        icon="chevron-down"
        size="sm"
        variant="quiet"
        label={t('editor.moreSaving')}
        aria-expanded={open}
        disabled={busy}
        onClick={() => setOpen((was) => !was)}
      />
      {open ? (
        <div className="absolute top-full left-0 z-20 mt-1 flex min-w-44 flex-col rounded-md border border-line bg-surface-3 p-1 shadow-2">
          <button
            type="button"
            className="cursor-pointer rounded-sm border-0 bg-transparent px-3 py-2 text-left text-fg text-sm hover:bg-white/6"
            onClick={() => {
              close();
              void saveAs(pack.id);
            }}
          >
            {t('editor.saveAs')}
          </button>
        </div>
      ) : null}
    </div>
  );
}

/** SIQuester's document toolbar, as far as phase 2 gives it something to do. */
export function PackToolbar({ pack }: { pack: EditorPack }) {
  const { t } = useTranslation();
  const busy = useEditor((state) => state.busy);
  const undo = useEditor((state) => state.undo);
  const redo = useEditor((state) => state.redo);
  const outline = useMemo(() => outlineOf(pack.history.present), [pack.history.present]);

  return (
    <div className="flex shrink-0 items-center gap-1 border-b border-line-subtle bg-surface-2 px-3 py-1.5">
      <SaveButton pack={pack} busy={busy} />
      <IconButton
        icon="undo"
        size="sm"
        variant="quiet"
        label={t('editor.undo')}
        disabled={!canUndo(pack.history)}
        onClick={() => undo(pack.id)}
      />
      <IconButton
        icon="redo"
        size="sm"
        variant="quiet"
        label={t('editor.redo')}
        disabled={!canRedo(pack.history)}
        onClick={() => redo(pack.id)}
      />
      <span className="min-w-0 flex-1" />
      <span title={t('editor.counter')} className="font-mono text-fg-muted text-sm tabular-nums">
        {outline.filled}/{outline.total}
      </span>
    </div>
  );
}
