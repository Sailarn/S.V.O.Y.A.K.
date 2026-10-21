import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import type { TablePlayer, TableScreen } from '@/lib/modules/tableTypes';
import { PanelTier } from '@/screens/game/PanelTier';
import type { ControlUser } from '@/screens/modules/ModuleControls';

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
  onUse: ControlUser;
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
