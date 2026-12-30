import type { OpenQuestion } from '@svoyak/protocol';
import { useTranslation } from 'react-i18next';
import { PanelTier } from '@/screens/game/PanelTier';

/** What the host alone is told about the open question: what is wrong with it in the pack, and
 *  the author's own note. */
export function HostNotes({ open }: { open: OpenQuestion }) {
  const { t } = useTranslation();
  return (
    <>
      {open.pointBroken ? (
        <PanelTier>
          <p className="text-amber-300 text-sm">{t('board.point.broken')}</p>
        </PanelTier>
      ) : null}
      {open.unknownType ? (
        <PanelTier>
          <p className="text-amber-300 text-sm">
            {t('board.unknownType', { type: open.unknownType })}
          </p>
        </PanelTier>
      ) : null}
      {open.hostNote ? (
        <PanelTier>
          <span className="sv-label">{t('board.hostNote')}</span>
          <p className="whitespace-pre-line wrap-anywhere text-fg-secondary text-sm">
            {open.hostNote}
          </p>
        </PanelTier>
      ) : null}
    </>
  );
}
