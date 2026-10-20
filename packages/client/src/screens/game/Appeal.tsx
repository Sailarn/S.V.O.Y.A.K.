import type { AppealKind, OpenQuestion, RoomView } from '@svoyak/protocol';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { useSecondsLeft } from '@/lib/useSecondsLeft';
import { StatusBanner } from '@/screens/game/StatusBanner';

const nameOf = (room: RoomView, seat: number) =>
  room.seats.find((each) => each.seat === seat)?.name ?? '';

/** This player's way to appeal, once the answer is shown (D-151): «Апеляція» for their own
 *  answer judged wrong, «Невірно» against the answer taken as right — each only when the
 *  server says this seat may. */
export function AppealButtons({
  open,
  seat,
  onAppeal,
}: {
  open: OpenQuestion;
  seat: number;
  onAppeal: (kind: AppealKind) => void;
}) {
  const { t } = useTranslation();
  const mine = open.appealable?.mine.includes(seat) ?? false;
  const against = open.appealable?.against.includes(seat) ?? false;
  if (!mine && !against) return null;

  return (
    <div className="flex shrink-0 justify-center gap-2">
      {mine ? (
        <Button variant="secondary" icon="gavel" onClick={() => onAppeal('mine')}>
          {t('appeal.mine')}
        </Button>
      ) : null}
      {against ? (
        <Button variant="secondary" icon="x" onClick={() => onAppeal('against')}>
          {t('appeal.against')}
        </Button>
      ) : null}
    </div>
  );
}

/** The appeal's violet banner over the stage, for everyone: who appeals, and what about. */
export function AppealBanner({ room }: { room: RoomView }) {
  const { t } = useTranslation();
  const appeal = room.game?.open?.appeal;
  if (!appeal) return null;
  const by = nameOf(room, appeal.by);
  const detail =
    appeal.kind === 'mine'
      ? t('appeal.claimMine', { by })
      : t('appeal.claimAgainst', { by, about: nameOf(room, appeal.about) });
  return <StatusBanner tone="appeal" icon="gavel" title={t('appeal.title')} detail={detail} />;
}

/** The vote (D-151), under the banner: the disputed answer, the pack's own, the time left,
 *  and — for a player asked — «Правильна» / «Неправильна»; for the host, the tally and the
 *  way to end it early. Nothing for anybody else. */
export function AppealVote({
  room,
  isHost,
  seat,
  onVote,
  onSettle,
}: {
  room: RoomView;
  isHost: boolean;
  seat: number | null;
  onVote: (right: boolean) => void;
  onSettle: (accept: boolean) => void;
}) {
  const { t } = useTranslation();
  const open = room.game?.open;
  const appeal = open?.appeal;
  const seconds = useSecondsLeft(appeal?.deadline ?? null, null);
  if (!open || !appeal) return null;

  const asked = seat !== null && appeal.voters.includes(seat);
  const voted = seat !== null && appeal.votes[seat] !== undefined;
  if (!isHost && !asked) return null;
  const about = nameOf(room, appeal.about);
  const cast = Object.values(appeal.votes);
  const right = appeal.fixed.right + cast.filter(Boolean).length;
  const wrong = appeal.fixed.wrong + cast.filter((vote) => !vote).length;

  return (
    <div className="absolute inset-x-2 top-12 z-20 flex justify-center">
      <div className="flex w-full max-w-110 flex-col gap-2 rounded-md border border-[#9C4FC4] bg-surface-2 p-3 text-sm shadow-2">
        <span className="font-semibold text-fg">{t('appeal.question', { about })}</span>
        <span className="text-fg-secondary">
          {appeal.answer
            ? t('appeal.answerTyped', { answer: appeal.answer })
            : t('appeal.answerSpoken', { about })}
        </span>
        {open.reveal && open.reveal.right.length > 0 ? (
          <span className="text-green-300">
            {t('appeal.packAnswer', { right: open.reveal.right.join(' · ') })}
          </span>
        ) : null}
        <span className="text-fg-muted">
          {t('appeal.tally', { right, wrong })}
          {seconds === null ? null : ` · ${t('appeal.seconds', { seconds })}`}
        </span>
        {asked && !voted ? (
          <div className="flex gap-2">
            <Button variant="accept" icon="check" block onClick={() => onVote(true)}>
              {t('appeal.voteRight')}
            </Button>
            <Button variant="reject" icon="x" block onClick={() => onVote(false)}>
              {t('appeal.voteWrong')}
            </Button>
          </div>
        ) : null}
        {asked && voted ? <span className="text-fg-muted">{t('appeal.voted')}</span> : null}
        {isHost ? (
          <div className="flex gap-2">
            <Button variant="secondary" icon="check" block onClick={() => onSettle(true)}>
              {t('appeal.accept')}
            </Button>
            <Button variant="secondary" icon="x" block onClick={() => onSettle(false)}>
              {t('appeal.reject')}
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
