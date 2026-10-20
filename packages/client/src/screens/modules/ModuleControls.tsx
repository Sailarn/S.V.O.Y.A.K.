import type { ControlUse, ModuleViewer } from '@svoyak/protocol';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { Input } from '@/components/forms/Input';
import { seatControls, type TablePlayer, type TableScreen } from '@/lib/modules/localTable';
import { BuzzButton } from '@/screens/game/BuzzButton';

const MAX_ANSWER = 200;

type Use = (control: ControlUse['control'], value?: string | number) => void;

/** A player's typed answer, sent to the module's brain; again, if they change their mind. */
function AnswerField({ onUse }: { onUse: Use }) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState('');

  return (
    <form
      className="flex w-full items-end gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (draft.trim() !== '') onUse('answer', draft.trim());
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

function PlayerControls({
  seat,
  screen,
  players,
  onUse,
  onPress,
}: {
  seat: number;
  screen: TableScreen;
  players: TablePlayer[];
  onUse: Use;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const on = seatControls(screen.controls, seat);

  return (
    <div className="flex flex-col gap-2">
      {screen.race?.includes(seat) ? <BuzzButton state="armed" onPress={onPress} /> : null}
      {on.includes('answer') ? <AnswerField onUse={onUse} /> : null}
      {on.includes('pass') ? (
        <Button variant="secondary" block onClick={() => onUse('pass')}>
          {t('board.buzz.pass')}
        </Button>
      ) : null}
      {on.includes('choose') ? (
        <div className="flex flex-col gap-2">
          <span className="text-fg-secondary text-sm">{t('module.choose')}</span>
          <div className="flex flex-wrap gap-2">
            {players.map((player) => (
              <Button key={player.seat} onClick={() => onUse('choose', player.seat)}>
                {player.name}
              </Button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function HostControls({
  screen,
  onUse,
  onEnd,
}: {
  screen: TableScreen;
  onUse: Use;
  onEnd: () => void;
}) {
  const { t } = useTranslation();
  const on = screen.controls.host;

  return (
    <div className="flex flex-col gap-2">
      {on.includes('verdict') ? (
        <div className="flex gap-2">
          <Button variant="accept" icon="check" block onClick={() => onUse('right')}>
            {t('board.judge.accept')}
          </Button>
          <Button variant="reject" icon="x" block onClick={() => onUse('wrong')}>
            {t('board.judge.reject')}
          </Button>
        </div>
      ) : null}
      <div className="flex gap-2">
        {on.includes('next') ? (
          <Button variant="primary" icon="arrow-right" block onClick={() => onUse('next')}>
            {t('board.next')}
          </Button>
        ) : null}
        <Button variant="secondary" icon="square" onClick={onEnd}>
          {t('moduleTest.end')}
        </Button>
      </div>
    </div>
  );
}

/** The game's own controls under a module's stage (D-155): the buzzer while a race is open,
 *  the answer field, «Пас», choosing a player; for the host the verdict, «Далі» and
 *  «Завершити модуль». The module switches them on; it never draws them. A watcher has none. */
export function ModuleControls({
  viewer,
  screen,
  players,
  onUse,
  onPress,
  onEnd,
}: {
  viewer: ModuleViewer;
  screen: TableScreen;
  players: TablePlayer[];
  onUse: Use;
  onPress: () => void;
  onEnd: () => void;
}) {
  if (viewer.role === 'host') return <HostControls screen={screen} onUse={onUse} onEnd={onEnd} />;
  if (viewer.role === 'player' && viewer.seat !== null) {
    return (
      <PlayerControls
        seat={viewer.seat}
        screen={screen}
        players={players}
        onUse={onUse}
        onPress={onPress}
      />
    );
  }
  return null;
}
