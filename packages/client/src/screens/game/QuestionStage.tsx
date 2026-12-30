import {
  type AppealKind,
  type OpenQuestion,
  type PlaybackAction,
  type PlaybackPart,
  type SeatView,
  stepsRemain,
  type TappedSpot,
} from '@svoyak/protocol';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { cn } from '@/lib/cn';
import { AnswerInput } from '@/screens/game/AnswerInput';
import { AppealButtons } from '@/screens/game/Appeal';
import { racesForAnAnswerer } from '@/screens/game/buzzState';
import { EarlierSlides, offersEarlier } from '@/screens/game/EarlierSlides';
import { LivePrompt } from '@/screens/game/LivePrompt';
import { MyBuzzer } from '@/screens/game/MyBuzzer';
import { NumberGuesses } from '@/screens/game/NumberGuesses';
import { PointAnswering } from '@/screens/game/PointAnswering';
import { PointPicture } from '@/screens/game/PointPicture';
import { PromptItem } from '@/screens/game/PromptItem';
import { lookBackSlides } from '@/screens/game/promptStep';
import { QuestionLookBack } from '@/screens/game/QuestionLookBack';
import { questionPlayback } from '@/screens/game/questionPlayback';
import { RevealedAnswer } from '@/screens/game/RevealedAnswer';
import { usePointPicture } from '@/screens/game/usePointPicture';
import { writesHere } from '@/screens/game/writing';

/** The question, drawn where the board was: a cell just opened, so the table sees what it
 *  hides instead of the board underneath it. Read-only for everyone here — the host's own
 *  controls that move it forward (arm the buzzers, judge, move on) live in the side panel,
 *  in the same spot "Start the game" sits before play begins. */
export function QuestionStage({
  packId,
  category,
  value,
  fullValue,
  open,
  paused,
  falseStart,
  mySeat,
  online,
  onBuzz,
  onPass,
  onAppeal,
  onSelectAnswer,
  onSubmitAnswer,
  onPointAnswer,
  onNumberAnswer,
  seats,
  onMediaEnded,
  pausedSince,
  onControlMedia,
}: {
  packId: string;
  category: string;
  value: number;
  /** What it was worth before wrong choices lowered its price (D-244); absent when none did. */
  fullValue?: number;
  /** The question as the server sent it. `secret` and `stake` reach this stage already
   *  answered — a hand-over or an auction put someone in the winner's spot before the table
   *  saw the question — so the buzzer says nothing to anyone but that seat; `forAll` and
   *  `stakeAll` never have one at all, judged one seat at a time from the side panel. */
  open: OpenQuestion;
  /** The host has paused the game: this seat's buzzer and choices wait for them. */
  paused: boolean;
  /** The room's false-start rule (D-69): whether early presses count, and the lock's length. */
  falseStart: { on: boolean; ms: number };
  /** Null for the host and for watchers — neither ever sees a buzzer of their own. */
  mySeat: number | null;
  /** This screen's line is open: its buzzer may invite a press. */
  online: boolean;
  onBuzz: () => void;
  /** This player appeals a verdict on the shown answer (D-151). */
  onAppeal: (kind: AppealKind) => void;
  /** This seat passes on the question (D-82). */
  onPass: () => void;
  /** The seat currently holding the floor taps one of `options` directly, in place of
   *  answering aloud and waiting on the host's own verdict. */
  onSelectAnswer: (label: string) => void;
  /** This seat's spot on a picture-point question (D-106). */
  onPointAnswer: (spot: TappedSpot) => void;
  /** This seat's number on a number question. */
  onNumberAnswer: (text: string) => void;
  /** Everybody seated: whose guess and whose pin each one is. */
  seats: SeatView[];
  /** This seat's own typed answer (D-72). */
  onSubmitAnswer: (text: string) => void;
  /** Every clip the step on screen waits for has played to its end — only the host's
   *  screen listens, and moves on to the next step or opens the buzzers (D-68, D-80). */
  onMediaEnded?: () => void;
  /** When the host paused the game, for the clips to stand still at; null while it runs. */
  pausedSince: number | null;
  /** The host's controls over the shared clips (D-88); absent for everyone else. */
  onControlMedia?: (part: PlaybackPart, action: PlaybackAction, position: number) => void;
}) {
  const { t } = useTranslation();
  const { kind, race, reveal } = open;
  // Once decided, the answer has the stage (D-83); anyone may look back at the question on
  // their own device. Whichever is hidden is gone, clips and all, so nothing plays unseen.
  const [showing, setShowing] = useState<'answer' | 'question'>('answer');
  const answerUp = reveal !== null && showing === 'answer';
  const { live, answerControl, background, backgroundItem } = questionPlayback(open, {
    pausedSince,
    ...(onControlMedia ? { onControlMedia } : {}),
  });
  // Only the seat the race gave the floor to, and only before the question is decided —
  // everyone else sees the same grid, read-only, the same as a tap from them would do
  // nothing on the server either.
  const canSelect = mySeat !== null && race?.winnerSeat === mySeat && !reveal && !paused;
  const { pictureUrl, pointsHere, picking, setPicking, markers, me } = usePointPicture(open, {
    packId,
    mySeat,
    paused,
    seats,
  });

  return (
    <div className="flex h-full min-h-0 w-full flex-col gap-3">
      <div className="flex shrink-0 items-center gap-3 border-line-subtle border-b pb-2">
        <span className="flex-1 truncate font-ui font-bold text-fg-secondary text-sm uppercase tracking-wide">
          {category}
        </span>
        {fullValue === undefined ? null : (
          <s className="font-mono text-fg-muted text-lg tabular-nums">{fullValue}</s>
        )}
        <span className="font-mono font-bold text-2xl text-gold-400 tabular-nums">{value}</span>
      </div>
      {/* Room under the stage for the earlier slides' button, so it never covers the question. */}
      <div className={cn('relative flex min-h-0 flex-1 flex-col', offersEarlier(open) && 'pb-12')}>
        {answerUp ? (
          <div className="flex min-h-0 flex-1 overflow-y-auto p-2 pb-12">
            <RevealedAnswer
              packId={packId}
              open={open}
              reveal={reveal}
              pausedSince={pausedSince}
              mySeat={mySeat}
              picture={pictureUrl ? { url: pictureUrl, markers } : null}
              {...(answerControl ? { control: answerControl } : {})}
            />
          </div>
        ) : pictureUrl && !reveal && !stepsRemain(open) ? (
          // Played through, a picture-point question is its picture: every wrong tap on it so
          // far, and this seat's own spot once sent (D-106).
          <div className="flex min-h-0 flex-1 flex-col p-2">
            <PointPicture url={pictureUrl} markers={markers} />
          </div>
        ) : reveal && lookBackSlides(open) > 1 ? (
          // Looked back at, a question of several steps is all of them, one slide each (D-98).
          <div className="flex min-h-0 flex-1 p-2 pb-12 text-center">
            <QuestionLookBack packId={packId} question={open} right={reveal.right} />
          </div>
        ) : (
          <LivePrompt
            packId={packId}
            open={open}
            live={live}
            canSelect={canSelect}
            onSelectAnswer={onSelectAnswer}
            pausedSince={pausedSince}
            {...(onMediaEnded ? { onMediaEnded } : {})}
          />
        )}
        {background && backgroundItem ? (
          <div className="absolute inset-x-2 bottom-2 z-10 flex justify-center">
            <PromptItem
              key={background.index}
              packId={packId}
              item={backgroundItem}
              follows={{ playback: background.playback, frozenAt: pausedSince }}
            />
          </div>
        ) : null}
        <EarlierSlides packId={packId} open={open} />
        {reveal ? (
          <Button
            variant="secondary"
            size="sm"
            icon={answerUp ? 'eye' : 'check'}
            className="absolute right-2 bottom-2 z-10"
            onClick={() => setShowing(answerUp ? 'question' : 'answer')}
          >
            {answerUp ? t('board.showQuestion') : t('board.showAnswer')}
          </Button>
        ) : null}
      </div>
      {pointsHere && pictureUrl ? (
        <PointAnswering
          open={open}
          mySeat={mySeat}
          picker={{ url: pictureUrl, markers, me, open: picking, setOpen: setPicking }}
          onAnswer={onPointAnswer}
        />
      ) : !open.point && mySeat !== null && writesHere(open, mySeat) ? (
        <AnswerInput
          open={open}
          seat={mySeat}
          onSubmit={open.number ? onNumberAnswer : onSubmitAnswer}
          {...(open.number ? { inputMode: 'decimal' as const } : {})}
        />
      ) : null}
      {open.number ? <NumberGuesses open={open} seats={seats} /> : null}
      {/* Once the answer is shown the buzzer has nothing left to offer, and its row would only
          push the stage down: the answer says whether this seat got it right. */}
      {mySeat !== null && reveal ? (
        <AppealButtons open={open} seat={mySeat} onAppeal={onAppeal} />
      ) : null}
      {mySeat !== null && !reveal && (racesForAnAnswerer(kind) || race?.winnerSeat === mySeat) ? (
        <MyBuzzer
          open={open}
          seat={mySeat}
          online={online}
          pausedSince={pausedSince}
          falseStart={falseStart}
          onBuzz={onBuzz}
          onPass={onPass}
        />
      ) : null}
    </div>
  );
}
