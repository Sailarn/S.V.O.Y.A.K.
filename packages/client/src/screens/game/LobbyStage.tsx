import type { RoomView } from '@svoyak/protocol';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Avatar } from '@/components/core/Avatar';
import { Badge } from '@/components/core/Badge';
import { Icon } from '@/components/core/Icon';
import { QrCode } from '@/components/core/QrCode';
import { cn } from '@/lib/cn';
import { useCopy } from '@/lib/useCopy';
import { roomRoute } from '@/routes';
import { ShareOverlay, useJoinLink } from '@/screens/game/ShareOverlay';
import { VoiceChatLink } from '@/screens/game/VoiceChatLink';

function InviteButton({
  icon,
  label,
  pin = false,
  onClick,
}: {
  icon: 'link' | 'copy' | 'check';
  label: string;
  pin?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-line bg-surface-2 px-4',
        'font-ui text-sm font-semibold text-fg hover:border-line-strong hover:bg-surface-3',
        pin && 'border-[#FFC53D59] font-mono tracking-[0.1em] text-gold-300',
      )}
    >
      <Icon name={icon} size={16} />
      {label}
    </button>
  );
}

/** What the screen says before the first question: how the buzzer works, and how to get
 *  the others in — the link, the PIN, and a QR code for a phone to scan (D-99). The frame
 *  around it is already the game's. */
export function LobbyStage({
  roomId,
  pin,
  ready,
  players,
  host,
  watchers,
  voiceLink,
}: {
  roomId: string;
  pin: string;
  ready: number;
  players: number;
  host: RoomView['host'];
  watchers: number;
  voiceLink: string | null;
}) {
  const { t } = useTranslation();
  const { copied, failed, copy } = useCopy();
  const link = `${window.location.origin}${roomRoute(roomId)}`;
  // The QR code carries the address other devices reach, not this page's own (D-99).
  const joinLink = useJoinLink(roomId);
  // A tap on the small code shows it big, on this screen only, for a phone across the room.
  const [qrBig, setQrBig] = useState(false);

  return (
    <div className="relative flex h-full min-h-0 w-full flex-col items-center justify-center gap-3 overflow-y-auto p-3 text-center">
      {qrBig ? <ShareOverlay roomId={roomId} pin={pin} onClose={() => setQrBig(false)} /> : null}
      {/* The stage is the widest thing on the screen; the copy may use it. On a phone it
          steps down instead, because there the stage is a strip above the seats. */}
      <div className="flex w-full flex-col gap-2 desk:max-w-[72ch] phone:max-w-[34ch]">
        <p className="font-display font-bold tracking-display text-balance text-ink-000 desk:text-2xl/[1.15] phone:text-md/[1.2]">
          {t('lobby.howToBuzz')}
        </p>
        <p className="font-display font-bold tracking-display text-balance text-ink-000 desk:text-2xl/[1.15] phone:text-md/[1.2]">
          {t('lobby.startsWhenReady')}
        </p>
      </div>

      <div className="flex flex-wrap justify-center gap-2">
        <InviteButton
          icon={copied === 'link' ? 'check' : 'link'}
          label={copied === 'link' ? t('lobby.copied') : t('lobby.invite')}
          onClick={() => copy('link', link)}
        />
        <InviteButton
          icon={copied === 'pin' ? 'check' : 'copy'}
          label={pin}
          pin
          onClick={() => copy('pin', pin)}
        />
        <VoiceChatLink link={voiceLink} />
      </div>

      {joinLink ? (
        <div className="flex flex-col items-center gap-1">
          <button
            type="button"
            aria-label={t('share.enlarge')}
            className="cursor-zoom-in"
            onClick={() => setQrBig(true)}
          >
            <QrCode value={joinLink} label={t('share.qr')} className="desk:w-40 phone:w-28" />
          </button>
          <span className="text-fg-muted text-xs">{t('share.scan')}</span>
        </div>
      ) : null}

      {/* A browser that refuses the clipboard still has to let the host share the game,
          so the link itself comes out where it can be selected by hand. */}
      {failed === 'link' ? (
        <input
          readOnly
          value={link}
          aria-label={t('lobby.invite')}
          className="w-full max-w-110 rounded-sm border border-line bg-sunken px-2 py-1 text-center font-mono text-xs text-fg-muted"
        />
      ) : null}

      <p className="flex items-center gap-1.5 text-sm text-fg-muted">
        <Icon name="check" size={14} />
        {t('lobby.readyCount', { ready, players })}
      </p>

      {/* Who is running the game is worth a line of its own: a table with nobody in the
          host's chair is waiting for something that will never happen. */}
      <div className="flex flex-wrap items-center justify-center gap-2 text-sm">
        <span className="sv-label">{t('lobby.host')}</span>
        {host ? (
          <span className="flex items-center gap-2">
            <Avatar src={host.pic} alt={host.name} size="sm" shape="circle" tone="host" />
            {host.name}
          </span>
        ) : (
          <span className="text-amber-300">{t('lobby.noHost')}</span>
        )}
        {watchers > 0 ? (
          <Badge tone="neutral">{t('lobby.watchers', { count: watchers })}</Badge>
        ) : null}
      </div>
    </div>
  );
}
