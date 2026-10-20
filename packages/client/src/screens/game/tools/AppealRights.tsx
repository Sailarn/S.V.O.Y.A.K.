import type { RoomView } from '@svoyak/protocol';
import { useTranslation } from 'react-i18next';
import { FormRow } from '@/components/forms/FormRow';
import { Switch } from '@/components/forms/Switch';

/** Who may appeal (D-151): every seated player, a switch each — on for everybody until the
 *  host takes the right from somebody who appeals every question. */
export function AppealRights({
  room,
  onChange,
}: {
  room: RoomView;
  onChange: (seat: number, allowed: boolean) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-2">
      {room.seats.map((seat) => {
        const allowed = !room.appealBarred.includes(seat.seat);
        return (
          <FormRow key={seat.seat} label={seat.name} control="fit">
            <Switch
              checked={allowed}
              label={allowed ? t('newGame.on') : t('newGame.off')}
              name={seat.name}
              onChange={(checked) => onChange(seat.seat, checked)}
            />
          </FormRow>
        );
      })}
    </div>
  );
}
