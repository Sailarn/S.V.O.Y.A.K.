import { outlineOf, withTypography } from '@svoyak/siq/document';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { IconButton } from '@/components/core/IconButton';
import { EDITOR_VIEWS, type EditorView } from '@/screens/editor/editorView';
import { SaveButton } from '@/screens/editor/SaveButton';
import { SearchBox } from '@/screens/editor/SearchBox';
import { ToolbarMenu } from '@/screens/editor/ToolbarMenu';
import { canRedo, canUndo, type EditorPack, useEditor } from '@/state/editor';

/** SIQuester's document toolbar. */
export function PackToolbar({
  pack,
  view,
  onView,
  panel,
  onPanel,
  onNormalize,
}: {
  pack: EditorPack;
  view: EditorView;
  onView: (view: EditorView) => void;
  panel: boolean;
  onPanel: (open: boolean) => void;
  onNormalize: () => void;
}) {
  const { t } = useTranslation();
  const edit = useEditor((state) => state.edit);
  const busy = useEditor((state) => state.busy);
  const undo = useEditor((state) => state.undo);
  const redo = useEditor((state) => state.redo);
  const removeUnusedFiles = useEditor((state) => state.removeUnusedFiles);
  const outline = useMemo(() => outlineOf(pack.history.present), [pack.history.present]);

  return (
    <div className="flex shrink-0 items-center gap-1 border-b border-line-subtle bg-surface-2 px-3 py-1.5">
      <IconButton
        icon="panel-left"
        size="sm"
        variant={panel ? 'on' : 'quiet'}
        label={t('editor.panel.toggle')}
        aria-pressed={panel}
        onClick={() => onPanel(!panel)}
      />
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
      <ToolbarMenu
        width="min-w-64"
        button={({ open, toggle }) => (
          <Button
            size="sm"
            variant="ghost"
            iconEnd="chevron-down"
            aria-expanded={open}
            onClick={toggle}
          >
            {t('editor.actions.title')}
          </Button>
        )}
        items={[
          { label: t('editor.actions.removeUnused'), onClick: () => removeUnusedFiles(pack.id) },
          { label: t('editor.normalize.action'), onClick: onNormalize },
          {
            label: t('editor.actions.typography'),
            onClick: () => edit(pack.id, withTypography(pack.history.present)),
          },
        ]}
      />
      {pack.removed.size ? (
        <span className="text-amber-300 text-xs">
          {t('editor.removedMark', { count: pack.removed.size })}
        </span>
      ) : null}
      <span className="min-w-0 flex-1" />
      <fieldset aria-label={t('editor.view.label')} className="m-0 flex gap-0.5 border-0 p-0">
        <IconButton
          icon="list-tree"
          size="sm"
          variant={view === EDITOR_VIEWS.tree ? 'on' : 'quiet'}
          label={t('editor.view.tree')}
          aria-pressed={view === EDITOR_VIEWS.tree}
          onClick={() => onView(EDITOR_VIEWS.tree)}
        />
        <IconButton
          icon="layout-grid"
          size="sm"
          variant={view === EDITOR_VIEWS.tiles ? 'on' : 'quiet'}
          label={t('editor.view.tiles')}
          aria-pressed={view === EDITOR_VIEWS.tiles}
          onClick={() => onView(EDITOR_VIEWS.tiles)}
        />
      </fieldset>
      <span title={t('editor.counter')} className="font-mono text-fg-muted text-sm tabular-nums">
        {outline.filled}/{outline.total}
      </span>
      <SearchBox key={pack.id} pack={pack} />
    </div>
  );
}
