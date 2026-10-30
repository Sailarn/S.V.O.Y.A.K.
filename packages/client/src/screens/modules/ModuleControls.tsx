import { type ControlChoice, seatControls } from '@svoyak/protocol';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { Input } from '@/components/forms/Input';
import type { TablePlayer, TableScreen } from '@/lib/modules/tableTypes';
import { BuzzButton } from '@/screens/game/BuzzButton';

const MAX_ANSWER = 200;

/** How a screen uses one of the game's controls a module switched on. */
export type ControlUser = (choice: ControlChoice) => void;

/** A player's typed answer, sent to the module's brain; again, if they change their mind. */
function AnswerField({ onUse }: { onUse: ControlUser }) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState('');

  return (
    <form
      className="flex w-full items-end gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (draft.trim() === '') return;
        onUse({ control: 'answer', value: draft.trim() });
        setDraft('');
      }}
    >
      <Input
        className="min-w-0 flex-1"
        value={draft}
        maxLength={MAX_ANSWER}
        placeholder={t('board.write.placeholder')}
        aria-label={t('board.write.label')}
        onChange={(event) => setDraft(event.target.value)}
      />
      <Button type="submit" variant="primary" icon="send" disabled={draft.trim() === ''}>
        {t('board.write.send')}
      </Button>
    </form>
  );
}

/** A player's controls, at the foot of the stage where a question puts its buzzer and answer
 *  field (D-155): the buzzer while a race is open for them, the answer field, «Пас», choosing a
 *  player — whatever the module switched on for this seat. */
export function PlayerModuleControls({
  seat,
  screen,
  players,
  onUse,
  onPress,
}: {
  seat: number;
  screen: TableScreen;
  players: TablePlayer[];
  onUse: ControlUser;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const on = seatControls(screen.controls, seat);
  const racing = screen.race?.includes(seat) ?? false;
  if (!racing && on.length === 0) return null;

  return (
    <div className="flex w-full shrink-0 flex-col gap-2">
      {on.includes('choose') ? (
        <div className="flex flex-col items-center gap-2">
          <span className="text-fg-secondary text-sm">{t('module.choose')}</span>
          <div className="flex flex-wrap justify-center gap-2">
            {players.map((player) => (
              <Button
                key={player.seat}
                onClick={() => onUse({ control: 'choose', value: player.seat })}
              >
                {player.name}
              </Button>
            ))}
          </div>
        </div>
      ) : null}
      {on.includes('answer') ? <AnswerField onUse={onUse} /> : null}
      {racing ? <BuzzButton state="armed" onPress={onPress} /> : null}
      {on.includes('pass') ? (
        <Button variant="secondary" block onClick={() => onUse({ control: 'pass' })}>
          {t('board.buzz.pass')}
        </Button>
      ) : null}
    </div>
  );
}
