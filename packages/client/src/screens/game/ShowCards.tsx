import type { PackIntro, SeatView } from '@svoyak/protocol';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { Icon } from '@/components/core/Icon';
import { Lightbox } from '@/components/feedback/Lightbox';
import { cn } from '@/lib/cn';
import { mediaUrl, packEntryOf } from '@/net/packs';
import { VoiceChatLink } from '@/screens/game/VoiceChatLink';

export const CARD =
  'flex h-full min-h-0 w-full flex-col items-center justify-center gap-4 overflow-y-auto p-3 text-center';
export const COMES_IN = 'motion-safe:animate-[sv-show-in_var(--dur-reveal)_var(--ease-out)]';

/** The pack's own card: its logo, its name, who made it, when, and what they say about
 *  it. It stays until the host moves on. */
export function PackCard({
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

/** The round's name, as clear as a title card: «Раунд N» first, whatever the pack calls it
 *  under that — unless the pack's name is only a number, which «Раунд N» already says. */
export function RoundCard({
  number,
  name,
  comment,
}: {
  number: number;
  name: string;
  comment?: string;
}) {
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

/** Who picks first, when the round opens with the lowest score tied: the host chooses among
 *  them, everyone else sees who it will be one of. */
export function ChooseFirstCard({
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
