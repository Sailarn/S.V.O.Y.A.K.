import { useTranslation } from 'react-i18next';
import { InfoCard } from '@/screens/game/InfoCard';
import { ScoreEditor, type Worth } from '@/screens/game/ScoreEditor';
import { type ScoreChanging, type ScoreDetail, standingOf } from '@/screens/game/scoreChange';
import { scoreText, signed } from '@/screens/game/scoreText';

/** What marking the line right or wrong is worth; nothing for a total typed over, which is
 *  nobody's answer. */
function worthOf(detail: ScoreDetail, penalty: boolean): Worth | undefined {
  if (detail.kind === 'score') return undefined;
  return { price: detail.price, questionKind: detail.questionKind ?? 'simple', penalty };
}

/** Where a line's points came from, in short: how it was judged, the module's own note, who
 *  gave it, whether it was changed since. */
function useOrigin(detail: ScoreDetail): string {
  const { t } = useTranslation();
  const parts: string[] = [];
  if (detail.kind === 'score') parts.push(t('feed.info.total'));
  if (detail.kind === 'moduleScore') parts.push(detail.reason ?? t('feed.info.module'));
  if (detail.kind !== 'score' && detail.outcome) parts.push(t(`feed.info.${detail.outcome}`));
  if (detail.kind === 'verdict' && detail.multiplier !== 1) {
    parts.push(t('feed.info.multiplier', { multiplier: detail.multiplier }));
  }
  if (detail.kind === 'verdict' && detail.given) parts.push(t('feed.info.given'));
  if (detail.changed) parts.push(t('feed.info.changed'));
  return parts.join(' · ');
}

/** The «i» behind any line that moved a score (`InfoCard`): the question, where the points came
 *  from, the score before and after, and for the host the one way to change them (D-231). */
export function ScoreLineInfo({
  entryId,
  detail,
  changing,
}: {
  entryId: string;
  detail: ScoreDetail;
  changing?: ScoreChanging;
}) {
  const { t } = useTranslation();
  const origin = useOrigin(detail);
  const standing = standingOf(detail);
  const before = detail.kind === 'score' ? detail.from : detail.before;
  const worth = changing ? worthOf(detail, changing.penalty) : undefined;
  // A line from before the host could change a typed total does not know its seat.
  const editable = changing !== undefined && detail.seat !== undefined;

  return (
    <InfoCard trigger={{ label: t('feed.info.open'), icon: editable ? 'pencil' : 'info' }}>
      {(close) => (
        <>
          <span className="font-semibold text-fg">
            {detail.subject}
            {detail.kind === 'score' ? null : ` · ${detail.theme} · ${detail.price}`}
          </span>
          <span>{origin}</span>
          <span className="font-mono tabular-nums">
            {scoreText(before)} → {scoreText(before + standing.delta)} ({signed(standing.delta)})
          </span>
          {editable ? (
            <ScoreEditor
              // A fresh start whenever the line itself has changed under it.
              key={`${standing.outcome}:${standing.delta}`}
              start={standing}
              {...(worth ? { worth } : {})}
              before={before}
              applyLabel={t('feed.info.apply')}
              ready={({ outcome, delta }) =>
                outcome !== standing.outcome || delta !== standing.delta
              }
              onApply={(changed) => {
                changing.onChange({ entryId, ...changed });
                close();
              }}
            />
          ) : null}
        </>
      )}
    </InfoCard>
  );
}
