import { type ControlChoice, seatControls } from '@svoyak/protocol';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { Input } from '@/components/forms/Input';
import { cn } from '@/lib/cn';
import type { TablePlayer, TableScreen } from '@/lib/modules/tableTypes';
import { BuzzButton, type BuzzState } from '@/screens/game/BuzzButton';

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

/** What the buzzer row offers this seat now. */
interface BuzzOffer {
  /** How the buzzer stands: open, waiting for the module, or passed for the whole question. */
  buzzer: Extract<BuzzState, 'armed' | 'locked' | 'passed'>;
  mayPass: boolean;
  mayPassAll: boolean;
  /** The module offers «Pass the whole question» in this cell: the buzzer takes a row of its
   *  own, both passes the row under it. */
  wholePass: boolean;
}

/** «Пас» and the buzzer on one row, as on any question: «Пас» greyed out while the module
 *  doesn't offer it, the buzzer locked while no race is open for this seat, so neither ever
 *  moves the other. In a cell that offers «Pass the whole question», the buzzer is on top, the
 *  full width, and the two passes share the row under it. */
function BuzzRow({
  offer,
  onUse,
  onPress,
}: {
  offer: BuzzOffer;
  onUse: ControlUser;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const pass = (
    <Button
      variant="secondary"
      size="lg"
      shortcut="pass"
      disabled={!offer.mayPass}
      className={cn(
        'min-w-0 basis-0 whitespace-nowrap px-2',
        offer.wholePass ? 'h-12 flex-1' : 'h-16 flex-3',
      )}
      onClick={() => onUse({ control: 'pass' })}
    >
      {t('board.buzz.pass')}
    </Button>
  );
  const buzzer = <BuzzButton state={offer.buzzer} onPress={onPress} />;
  if (!offer.wholePass) {
    return (
      <div className="flex h-16 shrink-0 gap-2">
        {pass}
        <div className="min-w-0 flex-7 basis-0">{buzzer}</div>
      </div>
    );
  }

  return (
    <div className="flex shrink-0 flex-col gap-2">
      <div className="h-16">{buzzer}</div>
      <div className="flex gap-2">
        {pass}
        <Button
          variant="secondary"
          size="lg"
          disabled={!offer.mayPassAll}
          className="h-12 min-w-0 flex-1 basis-0 whitespace-normal px-2 text-center leading-tight"
          onClick={() => onUse({ control: 'passAll' })}
        >
          {t('module.passAll')}
        </Button>
      </div>
    </div>
  );
}

/** A player's controls, at the foot of the stage where a question puts its buzzer and answer
 *  field (D-155): the buzzer and «Пас», the answer field, choosing a player — whatever the
 *  module switched on for this seat. */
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
  const mayPass = on.includes('pass');
  const mayPassAll = on.includes('passAll');
  // Out for the rest of the cell, not waiting — until the module lets the seat in again.
  const out = screen.passedAll.includes(seat) && !mayPass && !mayPassAll;
  const buzzer = racing ? 'armed' : out ? 'passed' : 'locked';
  // Once the module has used the buzzer row, or offered the whole pass, the row stays as it is
  // for the rest of the cell: a row that came and went with each clip would push everything
  // around it.
  const [buzzRow, setBuzzRow] = useState(false);
  const [wholePass, setWholePass] = useState(false);
  if ((racing || mayPass || mayPassAll || out) && !buzzRow) setBuzzRow(true);
  if ((mayPassAll || out) && !wholePass) setWholePass(true);
  if (!buzzRow && on.length === 0) return null;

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
      {buzzRow ? (
        <BuzzRow
          offer={{ buzzer, mayPass, mayPassAll, wholePass }}
          onUse={onUse}
          onPress={onPress}
        />
      ) : null}
    </div>
  );
}
