import type { OpenQuestion, SeatView, TappedSpot } from '@svoyak/protocol';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { PointPicker } from '@/screens/game/PointPicker';
import type { PointMarker } from '@/screens/game/PointPin';
import { sentSpot } from '@/screens/game/pointView';

/** This seat's turn to answer on a picture-point question (D-106): the button that opens
 *  the picture full-screen, and the picker itself, with every wrong tap so far marked. */
export function PointAnswering({
  open,
  mySeat,
  picker,
  onAnswer,
}: {
  open: OpenQuestion;
  mySeat: number | null;
  picker: {
    url: string;
    markers: PointMarker[];
    /** Whose pin is being placed. */
    me: SeatView | undefined;
    open: boolean;
    setOpen: (open: boolean) => void;
  };
  onAnswer: (spot: TappedSpot) => void;
}) {
  const { t } = useTranslation();
  const sent = sentSpot(open, mySeat);
  return (
    <>
      <div className="flex shrink-0 flex-col items-center gap-1">
        <Button variant="primary" size="lg" icon="crosshair" onClick={() => picker.setOpen(true)}>
          {t('board.point.open')}
        </Button>
        {sent ? <span className="text-fg-muted text-sm">{t('board.point.sent')}</span> : null}
      </div>
      {picker.open ? (
        <PointPicker
          url={picker.url}
          wrong={picker.markers.filter((marker) => marker.tone === 'wrong')}
          sent={sent}
          me={picker.me}
          onAnswer={onAnswer}
          onClose={() => picker.setOpen(false)}
        />
      ) : null}
    </>
  );
}
