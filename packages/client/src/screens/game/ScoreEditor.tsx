import {
  type FeedDetail,
  VERDICT_OUTCOMES,
  type VerdictOutcome,
  verdictDelta,
} from '@svoyak/protocol';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { Choice } from '@/screens/game/Choice';
import { pointsTyped, type Standing } from '@/screens/game/scoreChange';
import { scoreText, signed } from '@/screens/game/scoreText';

/** What a mark on a line is worth: the question's price, its kind, the room's penalty rule. */
export interface Worth {
  price: number;
  questionKind: Extract<FeedDetail, { kind: 'question' }>['questionKind'];
  penalty: boolean;
}

/** The same short words the judging pad uses. */
const MARK_LABELS: Record<VerdictOutcome, string> = {
  right: 'board.judge.accept',
  pass: 'board.judge.pass',
  wrong: 'board.judge.reject',
};

/** The points a mark is worth, by the rule the server scores with. */
export function pointsFor(outcome: VerdictOutcome, { price, questionKind, penalty }: Worth) {
  return verdictDelta({ penalty }, questionKind, { outcome, price, multiplier: 1 });
}

/** The one editor of points (D-231): a mark fills the number in, and the number may be typed
 *  over. A line that is nobody's answer has the number only (`worth` absent). */
export function ScoreEditor({
  start,
  worth,
  marks = VERDICT_OUTCOMES,
  before,
  applyLabel,
  ready,
  onApply,
}: {
  start: Standing;
  worth?: Worth;
  marks?: readonly VerdictOutcome[];
  /** The score the points were added to, to show what they make of it. */
  before?: number;
  applyLabel: string;
  /** Whether what is chosen so far can be applied, once the number is one. */
  ready: (standing: Standing) => boolean;
  onApply: (standing: Standing) => void;
}) {
  const { t } = useTranslation();
  const [outcome, setOutcome] = useState(start.outcome);
  const [draft, setDraft] = useState(String(start.delta));
  const delta = pointsTyped(draft, outcome);
  const standing = delta === null ? null : { outcome, delta };

  return (
    <span className="flex flex-col gap-1.5 border-line-subtle border-t pt-1.5">
      {worth ? (
        <>
          <span className="sv-label">{t('feed.info.change')}</span>
          <Choice
            label={t('feed.info.change')}
            options={marks.map((mark) => ({ value: mark, label: t(MARK_LABELS[mark]) }))}
            value={outcome}
            onChange={(mark) => {
              setOutcome(mark);
              setDraft(String(pointsFor(mark, worth)));
            }}
          />
        </>
      ) : null}
      <label className="flex flex-col gap-1">
        <span className="sv-label">{t('feed.info.changePoints')}</span>
        <input
          type="text"
          // With no mark to give the sign, a phone has to offer a minus.
          inputMode={outcome === null ? 'text' : 'numeric'}
          disabled={outcome === 'pass'}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onFocus={(event) => event.target.select()}
          className="h-8 rounded-sm border border-line bg-sunken px-2 font-mono tabular-nums outline-none focus:border-accent disabled:text-fg-muted"
        />
      </label>
      {delta === null ? null : (
        <span className="font-mono tabular-nums">
          {before === undefined
            ? signed(delta)
            : `${scoreText(before)} → ${scoreText(before + delta)} (${signed(delta)})`}
        </span>
      )}
      <Button
        variant="primary"
        size="sm"
        block
        disabled={standing === null || !ready(standing)}
        onClick={() => {
          if (standing) onApply(standing);
        }}
      >
        {applyLabel}
      </Button>
    </span>
  );
}
