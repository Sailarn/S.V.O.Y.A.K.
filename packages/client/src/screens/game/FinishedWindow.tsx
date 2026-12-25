import type { FeedEntry, FinishedQuestion } from '@svoyak/protocol';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { IconButton } from '@/components/core/IconButton';
import { useMediaUrl } from '@/lib/media/mediaSource';
import { useEscapeKey } from '@/lib/useEscapeKey';
import { packEntryOf } from '@/net/packs';
import { AnswerScreen } from '@/screens/game/AnswerScreen';
import { resultsOf } from '@/screens/game/finishedLines';
import { ModuleRecap } from '@/screens/game/ModuleRecap';
import { pointPictureOf } from '@/screens/game/pointView';
import { QuestionLookBack } from '@/screens/game/QuestionLookBack';
import { scoreText, signed } from '@/screens/game/scoreText';
import { useFinishedQuestion } from '@/state/finishedQuestion';

type Side = 'question' | 'answer';

/** The answer side: as the table saw it, its clips this device's own to play. */
function FinishedAnswer({ packId, question }: { packId: string; question: FinishedQuestion }) {
  const mediaUrl = useMediaUrl();
  const { point, reveal, options } = question;
  const picture = point && reveal.point ? pointPictureOf(question.prompt) : undefined;
  const entry = picture ? packEntryOf(picture) : null;
  return (
    <AnswerScreen
      packId={packId}
      reveal={reveal}
      options={options}
      answeredRight={false}
      {...(picture && point && reveal.point
        ? {
            point: {
              url: entry ? mediaUrl(packId, entry) : picture.value,
              markers: [],
              ring: { ...reveal.point, tolerance: point.tolerance, ratio: point.ratio },
            },
          }
        : {})}
    />
  );
}

function FinishedBody({ packId, question }: { packId: string; question: FinishedQuestion }) {
  const { t } = useTranslation();
  const [side, setSide] = useState<Side>('question');
  if (question.recap) return <ModuleRecap packId={packId} lines={question.recap} />;

  const answerUp = side === 'answer';
  return (
    <>
      <div className="flex min-h-0 flex-1 text-center">
        {answerUp ? (
          <FinishedAnswer packId={packId} question={question} />
        ) : (
          <QuestionLookBack
            packId={packId}
            question={{ ...question, wrongLabels: [] }}
            right={[]}
          />
        )}
      </div>
      <Button
        variant="secondary"
        size="sm"
        icon={answerUp ? 'eye' : 'check'}
        className="shrink-0 self-end"
        onClick={() => setSide(answerUp ? 'question' : 'answer')}
      >
        {t(answerUp ? 'board.showQuestion' : 'board.showAnswer')}
      </Button>
    </>
  );
}

/** Who scored what on the question, as its lines in the chat now stand. */
function Results({ feed, heading }: { feed: FeedEntry[]; heading: string }) {
  const { t } = useTranslation();
  const results = resultsOf(feed, heading);
  if (results.length === 0) return null;
  return (
    <ul
      aria-label={t('finished.results')}
      className="flex shrink-0 flex-wrap gap-x-4 gap-y-1 border-line-subtle border-t pt-2 text-sm"
    >
      {results.map(({ id, subject, delta }) => (
        <li key={id}>
          {subject}{' '}
          <span className={delta < 0 ? 'text-red-300' : 'text-green-300'}>{signed(delta)}</span>
        </li>
      ))}
    </ul>
  );
}

/** A question that is over, looked at again on this screen alone (D-240): what it showed, its
 *  answer and who scored, over the table, which goes on underneath. */
export function FinishedWindow({ packId, feed }: { packId: string; feed: FeedEntry[] }) {
  const { t } = useTranslation();
  const { heading, question, close } = useFinishedQuestion();
  useEscapeKey(close);
  // Leaving the room leaves nothing to come back to.
  useEffect(() => close, [close]);
  const detail = feed.find((entry) => entry.id === heading)?.detail;
  if (heading === null || detail?.kind !== 'question') return null;
  const title = `${detail.theme} · ${scoreText(detail.price)}`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center desk:p-6">
      <button
        type="button"
        aria-label={t('inspector.close')}
        className="absolute inset-0 cursor-default bg-(--scrim)"
        onClick={close}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="relative flex w-full flex-col gap-3 border-line bg-surface-1 p-4 shadow-3 desk:h-[min(80vh,44rem)] desk:max-w-4xl desk:rounded-lg desk:border phone:h-full phone:pt-[calc(env(safe-area-inset-top)+1rem)] phone:pb-[calc(env(safe-area-inset-bottom)+1rem)]"
      >
        <header className="flex shrink-0 items-center gap-2 border-line-subtle border-b pb-2">
          <h2 className="min-w-0 flex-1 truncate font-bold text-fg-secondary">{title}</h2>
          <IconButton
            icon="x"
            label={t('inspector.close')}
            variant="quiet"
            size="sm"
            onClick={close}
          />
        </header>
        {question === null || question === 'gone' ? (
          <p className="flex flex-1 items-center justify-center text-fg-muted text-sm">
            {t(question === 'gone' ? 'finished.gone' : 'finished.loading')}
          </p>
        ) : (
          <FinishedBody key={heading} packId={packId} question={question} />
        )}
        <Results feed={feed} heading={heading} />
      </div>
    </div>
  );
}
