import type { OpenQuestion } from '@svoyak/protocol';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { numberedSteps } from '@/screens/game/promptStep';
import { QuestionLookBack } from '@/screens/game/QuestionLookBack';

/** Whether the open question offers its earlier steps now: the host let everyone go back, and
 *  there is a step behind the one on screen. */
export function offersEarlier(open: OpenQuestion): boolean {
  return open.lookBack === true && !open.reveal && open.step > 0;
}

/** The open question's steps before the one on screen, once the host has let everyone go
 *  back to them (D-194): each device opens them on its own, over the stage, and returns to the
 *  question with one tap. Their clips are this device's own to play. */
export function EarlierSlides({ packId, open }: { packId: string; open: OpenQuestion }) {
  const { t } = useTranslation();
  const [looking, setLooking] = useState(false);
  if (!offersEarlier(open)) return null;
  const earlier = numberedSteps(open.prompt)
    .slice(0, open.step)
    .flatMap((step) => step.map(({ item }) => item));

  return (
    <>
      {looking ? (
        <div className="absolute inset-0 z-20 flex bg-(image:--surface-table) p-2 pb-12 text-center">
          <QuestionLookBack
            packId={packId}
            question={{ prompt: earlier, wrongLabels: [] }}
            right={[]}
          />
        </div>
      ) : null}
      <Button
        variant="secondary"
        size="sm"
        icon={looking ? 'arrow-right' : 'chevron-left'}
        className="absolute bottom-2 left-2 z-30"
        onClick={() => setLooking((was) => !was)}
      >
        {looking ? t('board.lookBack.back') : t('board.lookBack.earlier')}
      </Button>
    </>
  );
}
