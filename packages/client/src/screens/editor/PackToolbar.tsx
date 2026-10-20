import { modulesUsed, outlineOf, searchPack, withTypography } from '@svoyak/siq/document';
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
  const exportSiq = useEditor((state) => state.exportSiq);
  const hasModules = modulesUsed(pack.history.present).length > 0;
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
          {hasModules ? (
            <button
              type="button"
              className="cursor-pointer rounded-sm border-0 bg-transparent px-3 py-2 text-left text-fg text-sm hover:bg-white/6"
              onClick={() => {
                close();
                void exportSiq(pack.id);
              }}
            >
              {t('editor.exportSiq')}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/** A small menu under a button, closing on a pick, a press outside, or Escape. */
function ToolbarMenu({
  label,
  items,
}: {
  label: string;
  items: readonly { label: string; onClick: () => void }[];
}) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const menuRef = useCloseOnOutsidePress<HTMLDivElement>(open, close);
  useEscapeKey(close);
  return (
    <div ref={menuRef} className="relative">
      <Button
        size="sm"
        variant="ghost"
        iconEnd="chevron-down"
        aria-expanded={open}
        onClick={() => setOpen((was) => !was)}
      >
        {label}
      </Button>
      {open ? (
        <div className="absolute top-full left-0 z-20 mt-1 flex min-w-64 flex-col rounded-md border border-line bg-surface-3 p-1 shadow-2">
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              className="cursor-pointer rounded-sm border-0 bg-transparent px-3 py-2 text-left text-fg text-sm hover:bg-white/6"
              onClick={() => {
                close();
                item.onClick();
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** SIQuester's search: matches across the pack, previous and next jumping to each (D-121). */
function SearchBox({ pack }: { pack: EditorPack }) {
  const { t } = useTranslation();
  const revealItem = useEditor((state) => state.revealItem);
  const [query, setQuery] = useState('');
  const [current, setCurrent] = useState(0);
  const results = useMemo(
    () => searchPack(pack.history.present, query),
    [pack.history.present, query],
  );
  const go = (offset: number) => {
    if (results.length === 0) return;
    const next = (current + offset + results.length) % results.length;
    setCurrent(next);
    const path = results[next];
    if (path) revealItem(pack.id, path);
  };
  return (
    <div className="flex items-center gap-1">
      <input
        type="search"
        aria-label={t('editor.search.label')}
        placeholder={t('editor.search.label')}
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setCurrent(-1);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') go(event.shiftKey ? -1 : 1);
        }}
        className="h-8 w-56 rounded-sm border border-line bg-sunken px-2 text-fg text-sm outline-none focus:border-(--focus-ring)"
      />
      {query.trim() ? (
        <span className="w-16 text-center font-mono text-fg-muted text-xs tabular-nums">
          {results.length
            ? t('editor.search.position', {
                current: Math.max(current, 0) + 1,
                total: results.length,
              })
            : t('editor.search.nothing')}
        </span>
      ) : null}
      <IconButton
        icon="chevron-up"
        size="sm"
        variant="quiet"
        label={t('editor.search.previous')}
        disabled={!results.length}
        onClick={() => go(-1)}
      />
      <IconButton
        icon="chevron-down"
        size="sm"
        variant="quiet"
        label={t('editor.search.next')}
        disabled={!results.length}
        onClick={() => go(1)}
      />
    </div>
  );
}

/** SIQuester's document toolbar. */
export type EditorView = 'tree' | 'tiles';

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
        label={t('editor.actions.title')}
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
          variant={view === 'tree' ? 'on' : 'quiet'}
          label={t('editor.view.tree')}
          aria-pressed={view === 'tree'}
          onClick={() => onView('tree')}
        />
        <IconButton
          icon="layout-grid"
          size="sm"
          variant={view === 'tiles' ? 'on' : 'quiet'}
          label={t('editor.view.tiles')}
          aria-pressed={view === 'tiles'}
          onClick={() => onView('tiles')}
        />
      </fieldset>
      <span title={t('editor.counter')} className="font-mono text-fg-muted text-sm tabular-nums">
        {outline.filled}/{outline.total}
      </span>
      <SearchBox key={pack.id} pack={pack} />
    </div>
  );
}
