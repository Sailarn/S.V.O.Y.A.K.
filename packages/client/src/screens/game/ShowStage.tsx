import type { GameStats, GameView, SeatView, ShowState } from '@svoyak/protocol';
import { RoundEndStage } from '@/screens/game/RoundEndStage';
import { ChooseFirstCard, PackCard, RoundCard } from '@/screens/game/ShowCards';
import { RoundThemes, ThemeScroll } from '@/screens/game/ShowThemes';

/** The show that opens the game and every round after it (D-74), SIGame's way: the pack
 *  (until the host moves on), every theme of the game scrolling past, «Раунд N», its themes
 *  one at a time — then the board, once whoever picks first is known. A round that is over
 *  shows its results first (D-92). The timed cards move
 *  on by themselves; the host's «Далі» sooner. */
export function ShowStage({
  packId,
  game,
  show,
  seats,
  stats,
  isHost,
  voiceLink,
  onChooseFirst,
}: {
  packId: string;
  game: GameView;
  show: ShowState;
  voiceLink: string | null;
  seats: SeatView[];
  stats: GameStats;
  isHost: boolean;
  onChooseFirst: (seat: number) => void;
}) {
  const round = game.rounds[game.roundIndex];
  const heldAt = game.pausedSince;

  if (show.step === 'package') {
    return <PackCard packId={packId} intro={game.intro} voiceLink={voiceLink} />;
  }
  if (show.step === 'gameThemes') {
    return <ThemeScroll themes={game.intro.themes} show={show} heldAt={heldAt} />;
  }
  if (show.step === 'round') {
    return (
      <RoundCard
        number={game.roundIndex + 1}
        name={round?.name ?? ''}
        {...(round?.comment ? { comment: round.comment } : {})}
      />
    );
  }
  if (show.step === 'roundThemes') {
    return <RoundThemes themes={round?.themes ?? []} show={show} heldAt={heldAt} />;
  }
  if (show.step === 'roundEnd') {
    return (
      <RoundEndStage
        roundIndex={game.roundIndex}
        rounds={game.rounds}
        seats={seats}
        stats={stats}
        voiceLink={voiceLink}
      />
    );
  }
  return (
    <ChooseFirstCard
      candidates={show.candidates}
      seats={seats}
      isHost={isHost}
      onChoose={onChooseFirst}
    />
  );
}
