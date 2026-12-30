import type { SeatView, TappedSpot } from '@svoyak/protocol';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { IconButton } from '@/components/core/IconButton';
import { PointPicture } from '@/screens/game/PointPicture';
import type { PointMarker } from '@/screens/game/PointPin';

/** Choosing a spot, for whoever answers a picture-point question (D-106): the picture
 *  full-screen, a tap places the marker (held, a scope comes up to aim with), «Відповісти» sends it — a slip is never an answer.
 *  The wrong taps so far stay on it. */
export function PointPicker({
  url,
  wrong,
  sent,
  me,
  onAnswer,
  onClose,
}: {
  url: string;
  /** Taps already judged wrong, for whoever answers next to see. */
  wrong: PointMarker[];
  /** This seat's spot already sent, on an everyone-answers question. */
  sent: TappedSpot | null;
  /** Whose pin is being placed. */
  me: SeatView | undefined;
  onAnswer: (spot: TappedSpot) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [chosen, setChosen] = useState<TappedSpot | null>(sent);
  const markers: PointMarker[] = [
    ...wrong,
    ...(chosen ? [{ ...chosen, tone: 'chosen' as const, ...(me ? { player: me } : {}) }] : []),
  ];

  return (
    <div className="fixed inset-0 z-50 flex flex-col gap-3 bg-surface-1 p-3">
      <div className="flex shrink-0 items-center gap-2">
        <span className="flex-1 font-display font-bold text-lg tracking-display">
          {t('board.point.choose')}
        </span>
        <IconButton icon="x" label={t('board.point.close')} variant="quiet" onClick={onClose} />
      </div>
      <p className="shrink-0 text-fg-secondary text-sm">{t('board.point.hint')}</p>
      <PointPicture
        url={url}
        markers={markers}
        onTap={setChosen}
        tapLabel={t('board.point.choose')}
      />
      <Button
        variant="primary"
        size="lg"
        block
        icon="check"
        disabled={chosen === null}
        onClick={() => {
          if (!chosen) return;
          onAnswer(chosen);
          onClose();
        }}
      >
        {t('board.point.answer')}
      </Button>
    </div>
  );
}
