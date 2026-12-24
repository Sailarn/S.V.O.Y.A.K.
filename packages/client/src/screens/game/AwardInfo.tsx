import type { FeedDetail } from '@svoyak/protocol';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Choice } from '@/screens/game/Choice';
import { InfoCard } from '@/screens/game/InfoCard';
import { pointsFor, ScoreEditor } from '@/screens/game/ScoreEditor';
import type { ScoreChanging } from '@/screens/game/scoreChange';

/** The host's way to give points for a question that is over, from its heading (D-231): to
 *  whom, of those with no line under it, right or wrong, and how many. */
export function AwardInfo({
  entryId,
  question,
  changing,
}: {
  entryId: string;
  question: Extract<FeedDetail, { kind: 'question' }>;
  changing: ScoreChanging;
}) {
  const { t } = useTranslation();
  const [seat, setSeat] = useState<number | null>(null);
  const { price, questionKind } = question;
  const worth = { price, questionKind, penalty: changing.penalty };

  return (
    <InfoCard trigger={{ label: t('feed.award.open'), icon: 'pencil' }}>
      {(close) => (
        <>
          <span className="font-semibold text-fg">
            {question.theme} · {price}
          </span>
          <span className="sv-label">{t('feed.award.who')}</span>
          <Choice
            label={t('feed.award.who')}
            options={changing.seats.map((each) => ({ value: each.seat, label: each.name }))}
            value={seat}
            onChange={setSeat}
          />
          <ScoreEditor
            start={{ outcome: 'right', delta: pointsFor('right', worth) }}
            worth={worth}
            marks={['right', 'wrong']}
            applyLabel={t('feed.award.apply')}
            ready={() => seat !== null}
            onApply={({ outcome, delta }) => {
              if (seat === null || (outcome !== 'right' && outcome !== 'wrong')) return;
              changing.onAward({ entryId, seat, outcome, delta });
              close();
            }}
          />
        </>
      )}
    </InfoCard>
  );
}
