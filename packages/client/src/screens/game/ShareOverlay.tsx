import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { QrCode } from '@/components/core/QrCode';
import { useExternalOrigin } from '@/lib/share/useExternalOrigin';
import { roomRoute } from '@/routes';

/** The link another device opens to join this room (D-99), or null while it is not known. */
export function useJoinLink(roomId: string): string | null {
  const origin = useExternalOrigin();
  return origin ? `${origin}${roomRoute(roomId)}` : null;
}

/** The game's QR code, link and PIN on every screen at the table (D-99), until the host
 *  takes it down — like the pause, over the stage. */
export function ShareOverlay({
  roomId,
  pin,
  onClose,
}: {
  roomId: string;
  pin: string;
  /** Present on the host's screen only: the one who put it up takes it down. */
  onClose?: () => void;
}) {
  const { t } = useTranslation();
  const link = useJoinLink(roomId);

  return (
    <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 overflow-y-auto rounded-md bg-(--scrim) p-4 text-center backdrop-blur-[10px]">
      <span className="font-bold font-display text-far-md tracking-display">{t('share.join')}</span>
      {link ? (
        <QrCode
          value={link}
          label={t('share.qr')}
          className="aspect-square w-full max-w-[min(60vh,360px)] phone:max-w-60"
        />
      ) : null}
      <span className="text-fg-secondary text-sm">{t('share.scan')}</span>
      {link ? <span className="break-all font-mono text-fg-muted text-xs">{link}</span> : null}
      <span className="flex items-center gap-2">
        <span className="sv-label">{t('share.pin')}</span>
        <span className="font-bold font-mono text-far-sm text-gold-300 tracking-[0.1em]">
          {pin}
        </span>
      </span>
      {onClose ? (
        <Button variant="secondary" size="md" icon="x" onClick={onClose}>
          {t('share.hide')}
        </Button>
      ) : null}
    </div>
  );
}
