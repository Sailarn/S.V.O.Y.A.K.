import {
  type AppealKind,
  type OpenQuestion,
  optionsShown,
  type PlaybackAction,
  type PlaybackPart,
  type PointSpot,
  stepsRemain,
} from '@svoyak/protocol';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { cn } from '@/lib/cn';
import { useMediaUrl } from '@/lib/media/mediaSource';
import { packEntryOf } from '@/net/packs';
import { AnswerInput } from '@/screens/game/AnswerInput';
import { AnswerOptions } from '@/screens/game/AnswerOptions';
import { AnswerScreen } from '@/screens/game/AnswerScreen';
import { AppealButtons } from '@/screens/game/Appeal';
import { racesForAnAnswerer } from '@/screens/game/buzzState';
import type { MediaBarMode } from '@/screens/game/MediaBar';
import { MyBuzzer } from '@/screens/game/MyBuzzer';
import { PointPicker } from '@/screens/game/PointPicker';
import { PointPicture } from '@/screens/game/PointPicture';
import { PromptItem } from '@/screens/game/PromptItem';
import { PromptList } from '@/screens/game/PromptList';
import { answersByPoint, pointMarkers, pointPictureOf, sentSpot } from '@/screens/game/pointView';
import { lookBackSlides } from '@/screens/game/promptStep';
import { QuestionLookBack } from '@/screens/game/QuestionLookBack';

/** Whether this seat has a place to type on this question (D-72): every seat taking part
 *  in an everyone-answers question once writing has opened, or the seat holding the floor
 *  alone — never for a lettered-options question, answered by a tap instead. The field stays
 *  shown, locked, once the clock runs out, so the answer sent is still there to read. */
function writesHere(open: OpenQuestion, seat: number): boolean {
  if (open.reveal) return false;
  if (open.allAnswer) {
    return (
      open.answerDeadline !== null &&
      (open.allAnswer.pending.includes(seat) || seat in open.answers)
    );
  }
  return !open.options && open.race?.winnerSeat === seat && open.secretPrice?.chosen !== null;
}

/** The question, drawn where the board was: a cell just opened, so the table sees what it
 *  hides instead of the board underneath it. Read-only for everyone here — the host's own
 *  controls that move it forward (arm the buzzers, judge, move on) live in the side panel,
 *  in the same spot "Start the game" sits before play begins. */
export function QuestionStage({
  packId,
  category,
  value,
  open,
  paused,
  falseStart,
  mySeat,
  onBuzz,
  onPass,
  onAppeal,
  onSelectAnswer,
  onSubmitAnswer,
  onPointAnswer,
  seatNames,
  onMediaEnded,
  pausedSince,
  onControlMedia,
}: {
  packId: string;
  category: string;
  value: number;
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
  onBuzz: () => void;
  /** This player appeals a verdict on the shown answer (D-151). */
  onAppeal: (kind: AppealKind) => void;
  /** This seat passes on the question (D-82). */
  onPass: () => void;
  /** The seat currently holding the floor taps one of `options` directly, in place of
   *  answering aloud and waiting on the host's own verdict. */
  onSelectAnswer: (label: string) => void;
  /** This seat's spot on a picture-point question (D-106). */
  onPointAnswer: (spot: PointSpot) => void;
  /** Who sits where, to name every tap at the reveal. */
  seatNames: Record<number, string>;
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
  const { kind, prompt, options, race, wrongLabels, reveal } = open;
  // Once decided, the answer has the stage (D-83); anyone may look back at the question on
  // their own device. Whichever is hidden is gone, clips and all, so nothing plays unseen.
  const [showing, setShowing] = useState<'answer' | 'question'>('answer');
  const answerUp = reveal !== null && showing === 'answer';
  // Live, the question's clips play in step with everyone; looked back at, from the start.
  // Live, the question's clips follow the shared playback the host drives (D-88); looked
  // back at, they are this device's own.
  const hostControl = (part: PlaybackPart): (MediaBarMode & { kind: 'host' }) | undefined =>
    onControlMedia
      ? { kind: 'host', onControl: (action, position) => onControlMedia(part, action, position) }
      : undefined;
  const questionControl = hostControl('question');
  const liveSync = reveal
    ? {}
    : {
        follows: { playback: open.playback, frozenAt: pausedSince },
        ...(questionControl ? { onControl: questionControl } : {}),
      };
  const answerControl = hostControl('answer');
  // The pack's background music, under every step after its own until a clip takes over —
  // on its own playback, so a step changing doesn't start it again.
  const background = open.background && !reveal ? open.background : null;
  const backgroundItem = background ? open.prompt[background.index] : undefined;
  // Only the seat the race gave the floor to, and only before the question is decided —
  // everyone else sees the same grid, read-only, the same as a tap from them would do
  // nothing on the server either.
  const canSelect = mySeat !== null && race?.winnerSeat === mySeat && !reveal && !paused;
  const mediaUrl = useMediaUrl();
  const promptHasImage = prompt.some((item) => item.kind === 'image');
  // A picture-point question (D-106): its picture, and whether this seat answers on it now.
  const picture = open.point ? pointPictureOf(prompt) : undefined;
  const pictureEntry = picture ? packEntryOf(picture) : undefined;
  const pictureUrl = picture
    ? pictureEntry
      ? mediaUrl(packId, pictureEntry)
      : picture.value
    : null;
  const pointsHere =
    pictureUrl !== null && mySeat !== null && !paused && answersByPoint(open, mySeat);
  const [picking, setPicking] = useState(false);
  // The floor is this seat's: the picture opens full-screen for it, at once.
  useEffect(() => {
    if (pointsHere) setPicking(true);
  }, [pointsHere]);
  const markers = pointMarkers(open, { seat: mySeat, names: seatNames });

  return (
    <div className="flex h-full min-h-0 w-full flex-col gap-3">
      <div className="flex shrink-0 items-center gap-3 border-line-subtle border-b pb-2">
        <span className="flex-1 truncate font-ui font-bold text-fg-secondary text-sm uppercase tracking-wide">
          {category}
        </span>
        <span className="font-mono font-bold text-2xl text-gold-400 tabular-nums">{value}</span>
      </div>
      <div className="relative flex min-h-0 flex-1 flex-col">
        {answerUp ? (
          <div className="flex min-h-0 flex-1 overflow-y-auto p-2 pb-12">
            <AnswerScreen
              packId={packId}
              reveal={reveal}
              {...(open.answerPlayback
                ? { follows: { playback: open.answerPlayback, frozenAt: pausedSince } }
                : {})}
              {...(answerControl ? { onControl: answerControl } : {})}
              options={options}
              answeredRight={
                mySeat !== null && race?.winnerSeat === mySeat && !open.lockedOut.includes(mySeat)
              }
              {...(pictureUrl && reveal.point && open.point
                ? {
                    point: {
                      url: pictureUrl,
                      markers,
                      ring: {
                        ...reveal.point,
                        tolerance: open.point.tolerance,
                        ratio: open.point.ratio,
                      },
                    },
                  }
                : {})}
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
          <div
            className={cn(
              // Centred while it fits; taller than the screen, it starts at the top and
              // scrolls — plain centring would push its top out of reach.
              'flex min-h-0 flex-1 gap-4 overflow-y-auto p-2',
              // Room under the content for the corner button once it is there.
              reveal && 'pb-12',
              options
                ? 'flex-col items-center justify-center-safe phone:text-center'
                : 'flex-col items-center justify-center-safe text-center',
            )}
          >
            {options ? (
              <>
                {prompt.length > 0 ? (
                  // A picture takes the room above the choices on a big screen; text keeps
                  // its own size.
                  <div
                    className={cn(
                      'flex shrink-0 flex-col items-center gap-3',
                      promptHasImage && 'desk:min-h-0 desk:w-full desk:flex-1 desk:shrink',
                    )}
                  >
                    <PromptList
                      packId={packId}
                      prompt={prompt}
                      step={open.step}
                      {...liveSync}
                      withOptions
                      {...(onMediaEnded ? { onAllMediaEnded: onMediaEnded } : {})}
                    />
                  </div>
                ) : null}
                <AnswerOptions
                  packId={packId}
                  options={options}
                  correctLabels={reveal?.right ?? []}
                  wrongLabels={wrongLabels}
                  interactive={canSelect}
                  shown={optionsShown(open)}
                  onSelect={onSelectAnswer}
                />
              </>
            ) : (
              <PromptList
                packId={packId}
                prompt={prompt}
                step={open.step}
                {...liveSync}
                {...(onMediaEnded ? { onAllMediaEnded: onMediaEnded } : {})}
              />
            )}
          </div>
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
      {pointsHere ? (
        <div className="flex shrink-0 flex-col items-center gap-1">
          <Button variant="primary" size="lg" icon="crosshair" onClick={() => setPicking(true)}>
            {t('board.point.open')}
          </Button>
          {sentSpot(open, mySeat) ? (
            <span className="text-fg-muted text-sm">{t('board.point.sent')}</span>
          ) : null}
        </div>
      ) : !open.point && mySeat !== null && writesHere(open, mySeat) ? (
        <AnswerInput open={open} seat={mySeat} onSubmit={onSubmitAnswer} />
      ) : null}
      {picking && pointsHere && pictureUrl ? (
        <PointPicker
          url={pictureUrl}
          wrong={markers.filter((marker) => marker.tone === 'wrong')}
          sent={sentSpot(open, mySeat)}
          onAnswer={onPointAnswer}
          onClose={() => setPicking(false)}
        />
      ) : null}
      {/* Once the answer is shown the buzzer has nothing left to offer, and its row would only
          push the stage down: the answer says whether this seat got it right. */}
      {mySeat !== null && reveal ? (
        <AppealButtons open={open} seat={mySeat} onAppeal={onAppeal} />
      ) : null}
      {mySeat !== null && !reveal && (racesForAnAnswerer(kind) || race?.winnerSeat === mySeat) ? (
        <MyBuzzer
          open={open}
          seat={mySeat}
          paused={paused}
          falseStart={falseStart}
          onBuzz={onBuzz}
          onPass={onPass}
        />
      ) : null}
    </div>
  );
}
