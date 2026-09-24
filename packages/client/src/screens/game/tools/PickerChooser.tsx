import type { SeatView } from '@svoyak/protocol';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/core/Badge';
import { ToolRow } from '@/screens/game/tools/ToolRow';

/** Every seated player, whoever picks now marked: tapping another gives them the turn to
 *  choose the next question, the picker's minute starting over for them (D-77). */
export function PickerChooser({
  seats,
  pickerSeat,
  onChoose,
}: {
  seats: SeatView[];
  pickerSeat: number | null;
  onChoose: (seat: number) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-1.5">
      {seats.map((seat) => {
        const current = seat.seat === pickerSeat;
        return (
          <ToolRow
            key={seat.seat}
            icon="hand"
            title={seat.name}
            hint={t('tools.picker.seat', { seat: seat.seat, score: seat.score })}
            disabled={current}
            trailing={
              current ? <Badge tone="accent">{t('tools.picker.current')}</Badge> : undefined
            }
            onClick={() => onChoose(seat.seat)}
          />
        );
      })}
    </div>
  );
}
