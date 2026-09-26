import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { useCopy } from '@/lib/useCopy';
import { roomRoute } from '@/routes';

/** The host's ways to bring people in (D-99): this page's own link to copy, the PIN — a
 *  tap copies it — and the QR code put up on every screen at the table, or taken down. */
export function SharePanel({
  roomId,
  pin,
  shown,
  onShow,
}: {
  roomId: string;
  pin: string;
  shown: boolean;
  onShow: (shown: boolean) => void;
}) {
  const { t } = useTranslation();
  const { copied, failed, copy } = useCopy();
  const link = `${window.location.origin}${roomRoute(roomId)}`;

  return (
    <div className="flex flex-col gap-3">
      <Button
        variant="secondary"
        block
        icon={copied === 'link' ? 'check' : 'link'}
        onClick={() => copy('link', link)}
      >
        {copied === 'link' ? t('lobby.copied') : t('share.copyLink')}
      </Button>
      {/* A browser that refuses the clipboard still lets the link be copied by hand. */}
      {failed === 'link' ? (
        <input
          readOnly
          value={link}
          aria-label={t('share.copyLink')}
          className="w-full rounded-sm border border-line bg-sunken px-2 py-1 text-center font-mono text-fg-muted text-xs"
        />
      ) : null}

      <button
        type="button"
        onClick={() => copy('pin', pin)}
        className="flex cursor-pointer flex-col items-center gap-1 rounded-md border border-[#FFC53D59] bg-surface-2 px-4 py-3 hover:bg-surface-3"
      >
        <span className="sv-label">{t('share.pin')}</span>
        <span className="font-bold font-mono text-2xl text-gold-300 tracking-[0.15em]">{pin}</span>
        <span className="text-fg-muted text-xs">
          {copied === 'pin' ? t('lobby.copied') : t('share.pinHint')}
        </span>
      </button>

      <Button
        variant={shown ? 'secondary' : 'primary'}
        block
        icon={shown ? 'x' : 'qr-code'}
        onClick={() => onShow(!shown)}
      >
        {shown ? t('share.hide') : t('share.show')}
      </Button>
    </div>
  );
}
