import type {
  BoardTheme,
  GameStats,
  GameView,
  PackIntro,
  SeatView,
  ShowState,
} from '@svoyak/protocol';
import { useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { Icon } from '@/components/core/Icon';
import { Lightbox } from '@/components/feedback/Lightbox';
import { cn } from '@/lib/cn';
import { useServerTimeReached } from '@/lib/useServerTimeReached';
import { serverNow } from '@/net/connection';
import { mediaUrl, packEntryOf } from '@/net/packs';
import { RoundEndStage } from '@/screens/game/RoundEndStage';
import { entryAt, nextEntryAt } from '@/screens/game/showReveal';
import { VoiceChatLink } from '@/screens/game/VoiceChatLink';

const CARD =
  'flex h-full min-h-0 w-full flex-col items-center justify-center gap-4 overflow-y-auto p-3 text-center';
const COMES_IN = 'motion-safe:animate-[sv-show-in_var(--dur-reveal)_var(--ease-out)]';

/** The pack's own card: its logo, its name, who made it, when, and what they say about
 *  it. It stays until the host moves on. */
function PackCard({
  packId,
  intro,
  voiceLink,
}: {
  packId: string;
  intro: PackIntro;
  voiceLink: string | null;
}) {
  const { t } = useTranslation();
  const logoEntry = intro.logo ? packEntryOf(intro.logo) : undefined;
  const logoUrl = logoEntry ? mediaUrl(packId, logoEntry) : intro.logo?.value;
  const [zoomed, setZoomed] = useState(false);
  return (
    <div className={CARD}>
      {zoomed && logoUrl ? (
        <Lightbox source={logoUrl} alt={intro.name} onClose={() => setZoomed(false)} />
      ) : null}
      {logoUrl ? (
        <button
          type="button"
          aria-label={t('board.options.magnify')}
          onClick={() => setZoomed(true)}
          className="flex max-h-[40%] max-w-full cursor-zoom-in justify-center"
        >
          <img src={logoUrl} alt="" className="max-h-full max-w-full rounded-md object-contain" />
        </button>
      ) : (
        <Icon name="package" size={48} />
      )}
      <span className="font-bold font-display text-far-lg tracking-display">{intro.name}</span>
      {intro.authors.length > 0 ? (
        <span className="text-far-sm text-fg-secondary">
          {t('show.authors', { names: intro.authors.join(', ') })}
        </span>
      ) : null}
      {intro.date ? <span className="text-fg-muted text-sm">{intro.date}</span> : null}
      {intro.comment ? (
        <p className="max-w-xl whitespace-pre-line text-fg-secondary text-sm">{intro.comment}</p>
      ) : null}
      <VoiceChatLink link={voiceLink} />
    </div>
  );
}

/** Every theme of the game scrolling up past the table, SIGame's way: in from the bottom,
 *  the last one gone off the top as the card's time runs out. Somebody arriving late picks
 *  it up where it is; a pause holds it. */
function ThemeScroll({
  themes,
  show,
  heldAt,
}: {
  themes: string[];
  show: ShowState;
  heldAt: number | null;
}) {
  const { t } = useTranslation();
  const frame = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);

  useLayoutEffect(() => {
    const frameElement = frame.current;
    const listElement = list.current;
    if (!frameElement || !listElement || show.until === null) return;

    const animation = listElement.animate(
      [
        { transform: `translateY(${frameElement.clientHeight}px)` },
        { transform: `translateY(${-listElement.offsetHeight}px)` },
      ],
      { duration: show.until - show.startedAt, easing: 'linear', fill: 'both' },
    );
    animation.currentTime = Math.max(0, (heldAt ?? serverNow()) - show.startedAt);
    if (heldAt !== null) animation.pause();
    return () => animation.cancel();
  }, [show.startedAt, show.until, heldAt]);

  return (
    <div className="flex h-full min-h-0 w-full flex-col items-center gap-2 p-3">
      <span className="sv-label shrink-0">{t('show.gameThemes')}</span>
      <div ref={frame} className="relative min-h-0 w-full flex-1 overflow-hidden">
        <ul
          ref={list}
          className="absolute inset-x-0 top-0 flex flex-col items-center gap-3 text-center"
        >
          {themes.map((theme, index) => (
            // A pack's own fixed list of themes; two may share a name.
            // biome-ignore lint/suspicious/noArrayIndexKey: see above.
            <li key={index} className="font-bold font-display text-far-lg tracking-display">
              {theme}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** The round's name, as clear as a title card: «Раунд N» first, whatever the pack calls it
 *  under that — unless the pack's name is only a number, which «Раунд N» already says. */
function RoundCard({ number, name, comment }: { number: number; name: string; comment?: string }) {
  const { t } = useTranslation();
  const named = name.trim() !== '' && !/^\d+$/.test(name.trim());
  return (
    <div className={CARD}>
      <span className={cn('font-bold font-display text-far-xl tracking-display', COMES_IN)}>
        {t('show.round', { number })}
      </span>
      {named ? (
        <span className="font-display font-semibold text-far-lg text-fg-secondary">{name}</span>
      ) : null}
      {comment ? (
        <p className="max-w-xl whitespace-pre-line text-fg-secondary text-sm">{comment}</p>
      ) : null}
    </div>
  );
}

/** The round's themes one at a time, each on its own for a moment, as big as it goes, with
 *  the author's note on it when there is one. */
function RoundThemes({
  themes,
  show,
  heldAt,
}: {
  themes: BoardTheme[];
  show: ShowState;
  heldAt: number | null;
}) {
  const pace = {
    startedAt: show.startedAt,
    until: show.until ?? show.startedAt,
    total: themes.length,
  };
  // Re-renders as each theme comes up; which one is up is read off the clock.
  useServerTimeReached(heldAt === null ? nextEntryAt(pace, serverNow()) : null);
  const current = entryAt(pace, heldAt ?? serverNow());

  return (
    <div className={CARD}>
      <span
        key={current}
        className={cn(
          'max-w-full break-words font-bold font-display text-far-xl tracking-display',
          COMES_IN,
        )}
      >
        {themes[current]?.name}
      </span>
      {themes[current]?.comment ? (
        <p className="max-w-xl whitespace-pre-line text-fg-secondary text-sm">
          {themes[current]?.comment}
        </p>
      ) : null}
    </div>
  );
}

/** Who picks first, when the round opens with the lowest score tied: the host chooses among
 *  them, everyone else sees who it will be one of. */
function ChooseFirstCard({
  candidates,
  seats,
  isHost,
  onChoose,
}: {
  candidates: number[];
  seats: SeatView[];
  isHost: boolean;
  onChoose: (seat: number) => void;
}) {
  const { t } = useTranslation();
  const nameOf = (seat: number) => seats.find((entry) => entry.seat === seat)?.name ?? '';
  return (
    <div className={CARD}>
      <Icon name="hand" size={48} />
      <span className="font-bold font-display text-xl tracking-display">
        {t('show.chooseFirst.title')}
      </span>
      <span className="text-fg-muted text-sm">
        {isHost
          ? t('show.chooseFirst.host')
          : t('show.chooseFirst.waiting', { names: candidates.map(nameOf).join(', ') })}
      </span>
      {isHost ? (
        <div className="flex flex-wrap justify-center gap-2">
          {candidates.map((seat) => (
            <Button key={seat} variant="secondary" onClick={() => onChoose(seat)}>
              {nameOf(seat)}
            </Button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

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
