import { checkPack, outlineOf } from '@svoyak/siq/document';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/core/Icon';
import { placeLabel } from '@/screens/editor/place';
import { usePackPixels } from '@/screens/editor/usePackPixels';
import { type EditorPack, packFiles, useEditor } from '@/state/editor';

/** SIQuester's warnings, as a strip along the bottom (D-121): collapsed to a count, open to
 *  the list; each names its place and jumps there. Nothing here stops a save. */
export function CheckStrip({ pack }: { pack: EditorPack }) {
  const { t } = useTranslation();
  const revealItem = useEditor((state) => state.revealItem);
  const [open, setOpen] = useState(false);
  const document = pack.history.present;
  const files = usePackPixels(
    pack,
    useMemo(() => packFiles(pack), [pack]),
  );
  const warnings = useMemo(() => checkPack(document, files), [document, files]);
  const outline = useMemo(() => outlineOf(document), [document]);
  const words = {
    pack: t('editor.check.pack'),
    files: t('editor.check.files'),
    untitled: t('editor.tree.untitled'),
  };

  return (
    <div className="shrink-0 border-line-subtle border-t bg-surface-2">
      <button
        type="button"
        aria-expanded={open}
        disabled={warnings.length === 0}
        className="flex w-full cursor-pointer items-center gap-2 border-0 bg-transparent px-4 py-2 text-left text-sm disabled:cursor-default"
        onClick={() => setOpen((was) => !was)}
      >
        <Icon
          name={warnings.length ? 'info' : 'check'}
          size={16}
          className={warnings.length ? 'text-amber-300' : 'text-green-400'}
        />
        <span className={warnings.length ? 'text-fg' : 'text-fg-muted'}>
          {warnings.length
            ? t('editor.check.title', { count: warnings.length })
            : t('editor.check.clean')}
        </span>
        {warnings.length ? (
          <span className="ml-auto text-fg-muted text-xs">
            {open ? t('editor.check.hide') : t('editor.check.show')}
          </span>
        ) : null}
      </button>
      {open && warnings.length ? (
        <ul className="max-h-48 overflow-y-auto px-2 pb-2">
          {warnings.map((warning, index) => {
            const { path } = warning;
            const text = t(`editor.check.${warning.kind}`, { detail: warning.detail });
            return (
              // biome-ignore lint/suspicious/noArrayIndexKey: two warnings can say the same about the same place; their order is theirs
              <li key={index}>
                <button
                  type="button"
                  disabled={path === null}
                  className="flex w-full cursor-pointer items-baseline gap-3 rounded-sm border-0 bg-transparent px-2 py-1 text-left text-sm hover:bg-white/6 disabled:cursor-default disabled:hover:bg-transparent"
                  onClick={() => {
                    if (path) revealItem(pack.id, path);
                  }}
                >
                  <span className="w-56 shrink-0 truncate text-fg-muted">
                    {placeLabel(outline, path, words)}
                  </span>
                  <span className="min-w-0 text-fg-secondary">{text}</span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
