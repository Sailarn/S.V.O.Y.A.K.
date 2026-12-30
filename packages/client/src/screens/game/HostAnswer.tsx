import type { OpenQuestion } from '@svoyak/protocol';
import { useTranslation } from 'react-i18next';
import { SlashedText } from '@/components/core/SlashedText';
import { HostPointSpot } from '@/screens/game/HostPointSpot';
import { PanelTier } from '@/screens/game/PanelTier';

/** The answer, for the host to go by — and argue over (D-97): its words, a picture-point
 *  question's spot on its picture, and the pack's answers not to accept, from the moment a
 *  cell is picked until the table sees it revealed. Just above the chat. */
export function HostAnswer({ packId, open }: { packId: string; open: OpenQuestion | null }) {
  const { t } = useTranslation();
  const right = open?.hostAnswer?.right ?? [];
  const wrong = open?.hostAnswer?.wrong ?? [];
  const spot = open?.hostAnswer?.spot;
  if (!open || open.reveal || (right.length + wrong.length === 0 && !spot)) return null;
  return (
    <PanelTier>
      <span className="sv-label">{t('board.hostAnswer')}</span>
      {spot ? <HostPointSpot packId={packId} open={open} spot={spot} /> : null}
      {right.map((line) => (
        <p
          key={line}
          className="whitespace-pre-line wrap-anywhere font-semibold text-gold-400 text-sm"
        >
          <SlashedText text={line} />
        </p>
      ))}
      {wrong.length > 0 ? (
        <>
          <span className="sv-label">{t('board.hostWrong')}</span>
          {wrong.map((line) => (
            <p key={line} className="whitespace-pre-line wrap-anywhere text-red-300 text-sm">
              <SlashedText text={line} />
            </p>
          ))}
        </>
      ) : null}
    </PanelTier>
  );
}
