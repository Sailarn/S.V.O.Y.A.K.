import type { ControlUse } from '@svoyak/protocol';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { Input } from '@/components/forms/Input';
import { seatControls, type TablePlayer, type TableScreen } from '@/lib/modules/localTable';
import { BuzzButton } from '@/screens/game/BuzzButton';
import { PanelTier } from '@/screens/game/PanelTier';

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
        if (draft.trim() === '') return;
        onUse('answer', draft.trim());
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
  onUse: Use;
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
              <Button key={player.seat} onClick={() => onUse('choose', player.seat)}>
                {player.name}
              </Button>
            ))}
          </div>
        </div>
      ) : null}
      {on.includes('answer') ? <AnswerField onUse={onUse} /> : null}
      {racing ? <BuzzButton state="armed" onPress={onPress} /> : null}
      {on.includes('pass') ? (
        <Button variant="secondary" block onClick={() => onUse('pass')}>
          {t('board.buzz.pass')}
        </Button>
      ) : null}
    </div>
  );
}

/** The module's proposed result, for the host to accept or decline (§2): the scores move only
 *  once it is accepted. */
function ProposalTier({
  proposal,
  players,
  onSettle,
}: {
  proposal: NonNullable<TableScreen['proposal']>;
  players: TablePlayer[];
  onSettle: (accepted: boolean) => void;
}) {
  const { t } = useTranslation();
  const nameOf = (seat: number) => players.find((player) => player.seat === seat)?.name ?? '';

  return (
    <PanelTier>
      <span className="sv-label">{t('module.proposal')}</span>
      {proposal.summary ? <p className="font-semibold text-sm">{proposal.summary}</p> : null}
      {proposal.scores.length === 0 ? (
        <p className="text-fg-muted text-sm">{t('module.nothingProposed')}</p>
      ) : (
        proposal.scores.map((score) => (
          <p key={score.seat} className="text-sm">
            {nameOf(score.seat)}{' '}
            <span className={score.delta < 0 ? 'text-red-300' : 'text-green-300'}>
              {score.delta > 0 ? '+' : ''}
              {score.delta}
            </span>
            {score.note ? <span className="text-fg-muted"> · {score.note}</span> : null}
          </p>
        ))
      )}
      <div className="flex gap-2">
        <Button variant="accept" icon="check" block onClick={() => onSettle(true)}>
          {t('module.accept')}
        </Button>
        <Button variant="reject" icon="x" block onClick={() => onSettle(false)}>
          {t('module.decline')}
        </Button>
      </div>
    </PanelTier>
  );
}

/** The host's side panel during a module (D-155), in the blocks a question's panel uses: the
 *  verdict on whoever answers — with what they typed — and «Далі», whatever the module
 *  switched on; «Завершити модуль»; the answer to go by; and, once it has finished, its
 *  proposal. */
export function HostModulePanel({
  screen,
  players,
  settled,
  onUse,
  onEnd,
  onSettle,
}: {
  screen: TableScreen;
  players: TablePlayer[];
  /** Whether the host has accepted the proposal, declined it, or not yet. */
  settled: 'accepted' | 'declined' | null;
  onUse: Use;
  onEnd: () => void;
  onSettle: (accepted: boolean) => void;
}) {
  const { t } = useTranslation();
  const { controls, proposal, answers } = screen;
  const answering = controls.answering;
  const who = players.find((player) => player.seat === answering)?.name;
  const said = answering === null ? undefined : answers[answering];

  if (proposal) {
    if (settled) {
      return (
        <PanelTier>
          <p className="text-fg-secondary text-sm">
            {settled === 'accepted' ? t('module.accepted') : t('module.declined')}
          </p>
        </PanelTier>
      );
    }
    return <ProposalTier proposal={proposal} players={players} onSettle={onSettle} />;
  }

  return (
    <>
      {controls.host.length > 0 ? (
        <PanelTier>
          {controls.host.includes('verdict') ? (
            <>
              {who ? (
                <div className="flex min-w-0 flex-col">
                  <span className="truncate font-semibold">{who}</span>
                  <span className={said ? 'break-words text-fg' : 'text-fg-muted text-sm'}>
                    {said ? `«${said}»` : t('board.judge.aloud')}
                  </span>
                </div>
              ) : null}
              <div className="flex gap-2">
                <Button variant="accept" icon="check" block onClick={() => onUse('right')}>
                  {t('board.judge.accept')}
                </Button>
                <Button variant="reject" icon="x" block onClick={() => onUse('wrong')}>
                  {t('board.judge.reject')}
                </Button>
              </div>
            </>
          ) : null}
          {controls.host.includes('next') ? (
            <Button
              variant="primary"
              size="lg"
              icon="arrow-right"
              block
              onClick={() => onUse('next')}
            >
              {t('board.next')}
            </Button>
          ) : null}
        </PanelTier>
      ) : null}
      <PanelTier>
        <Button variant="secondary" size="sm" icon="square" block onClick={onEnd}>
          {t('moduleTest.end')}
        </Button>
      </PanelTier>
      {controls.hostAnswer ? (
        <PanelTier>
          <span className="sv-label">{t('board.hostAnswer')}</span>
          <p className="whitespace-pre-line font-semibold text-gold-400 text-sm">
            {controls.hostAnswer}
          </p>
        </PanelTier>
      ) : null}
    </>
  );
}
