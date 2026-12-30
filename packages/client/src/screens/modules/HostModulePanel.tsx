import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { SlashedText } from '@/components/core/SlashedText';
import type { TablePlayer, TableScreen } from '@/lib/modules/tableTypes';
import { PanelTier } from '@/screens/game/PanelTier';
import type { ControlUser } from '@/screens/modules/ModuleControls';
import { ModuleVerdict } from '@/screens/modules/ModuleVerdict';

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
            <ModuleVerdict
              key={answering ?? 'nobody'}
              answer={{ who, said }}
              multiplied={controls.host.includes('multiplier')}
              onUse={onUse}
            />
          ) : null}
          {controls.host.includes('next') ? (
            <Button
              variant="primary"
              size="lg"
              icon="arrow-right"
              block
              onClick={() => onUse({ control: 'next' })}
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
          <p className="whitespace-pre-line wrap-anywhere font-semibold text-gold-400 text-sm">
            <SlashedText text={controls.hostAnswer} />
          </p>
        </PanelTier>
      ) : null}
    </>
  );
}
