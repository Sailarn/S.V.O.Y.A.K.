import { modulesUsed } from '@svoyak/siq/document';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { IconButton } from '@/components/core/IconButton';
import { ToolbarMenu } from '@/screens/editor/ToolbarMenu';
import { type EditorPack, useEditor } from '@/state/editor';

/** Save, with Save as under its arrow (SIQuester's save button) — and, for a pack with
 *  modules, a plain `.siq` without them. */
export function SaveButton({ pack, busy }: { pack: EditorPack; busy: boolean }) {
  const { t } = useTranslation();
  const save = useEditor((state) => state.save);
  const saveAs = useEditor((state) => state.saveAs);
  const exportSiq = useEditor((state) => state.exportSiq);
  const hasModules = modulesUsed(pack.history.present).length > 0;
  const items = [
    { label: t('editor.saveAs'), onClick: () => void saveAs(pack.id) },
    ...(hasModules
      ? [{ label: t('editor.exportSiq'), onClick: () => void exportSiq(pack.id) }]
      : []),
  ];

  return (
    <ToolbarMenu
      className="flex"
      width="min-w-44"
      items={items}
      button={({ open, toggle }) => (
        <>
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
            onClick={toggle}
          />
        </>
      )}
    />
  );
}
