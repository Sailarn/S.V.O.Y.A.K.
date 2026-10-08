import { packTitle } from '@svoyak/siq/document';
import { useTranslation } from 'react-i18next';
import { Dialog } from '@/components/feedback/Dialog';
import { type DraftOffer, type EditorPack, useEditor } from '@/state/editor';

/** Closing a pack with unsaved changes: Save, Don't save, or Cancel. */
export function UnsavedDialog({ pack, onDone }: { pack: EditorPack; onDone: () => void }) {
  const { t } = useTranslation();
  const save = useEditor((state) => state.save);
  const close = useEditor((state) => state.close);
  const name = packTitle(pack.history.present) || pack.fileName;

  return (
    <Dialog
      title={t('editor.unsaved.title', { name })}
      description={t('editor.unsaved.description')}
      confirmLabel={t('editor.unsaved.save')}
      cancelLabel={t('editor.unsaved.cancel')}
      alternative={{
        label: t('editor.unsaved.discard'),
        onClick: () => {
          onDone();
          void close(pack.id);
        },
      }}
      onCancel={onDone}
      onConfirm={() => {
        onDone();
        void save(pack.id).then((saved) => (saved ? close(pack.id) : undefined));
      }}
    />
  );
}

/** Unsaved changes a closed editor left: Restore, Discard, or Later. */
export function RestoreDialog({ draft }: { draft: DraftOffer }) {
  const { t, i18n } = useTranslation();
  const restore = useEditor((state) => state.restore);
  const discard = useEditor((state) => state.discardDraft);
  const postpone = useEditor((state) => state.postponeDraft);
  const time = new Date(draft.savedAt).toLocaleString(i18n.language);

  return (
    <Dialog
      title={t('editor.restore.title', { name: draft.fileName })}
      description={t('editor.restore.description', { time })}
      confirmLabel={t('editor.restore.restore')}
      cancelLabel={t('editor.restore.later')}
      alternative={{ label: t('editor.restore.discard'), onClick: () => void discard(draft.id) }}
      onCancel={() => postpone(draft.id)}
      onConfirm={() => void restore(draft.id)}
    />
  );
}
