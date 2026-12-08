import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { roomIdOfLink } from '@/routes';

/** How often a frame of the camera is looked at for a code. */
const SCAN_EVERY_MS = 250;

type Trouble = 'denied' | 'notAGame' | null;

/** The camera, looking for a game's QR code (D-181): the installed app scans the code on the
 *  TV itself, since the phone's own camera would open the link in the browser instead. Hands
 *  the room over the moment it reads one; anything else it reads says so and goes on. */
export function QrScanner({
  onRoom,
  onClose,
}: {
  onRoom: (roomId: string) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const video = useRef<HTMLVideoElement>(null);
  const [trouble, setTrouble] = useState<Trouble>(null);
  const latest = useRef(onRoom);
  latest.current = onRoom;

  useEffect(() => {
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setInterval> | undefined;
    let stopped = false;
    const canvas = document.createElement('canvas');

    const start = async () => {
      const [{ default: readCode }, camera] = await Promise.all([
        import('jsqr'),
        navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }),
      ]);
      stream = camera;
      const element = video.current;
      if (stopped || !element) return;
      element.srcObject = camera;
      await element.play();
      timer = setInterval(() => {
        const { videoWidth: width, videoHeight: height } = element;
        const context = canvas.getContext('2d', { willReadFrequently: true });
        if (!context || width === 0) return;
        canvas.width = width;
        canvas.height = height;
        context.drawImage(element, 0, 0, width, height);
        const code = readCode(context.getImageData(0, 0, width, height).data, width, height);
        if (!code) return;
        const roomId = roomIdOfLink(code.data);
        if (roomId) latest.current(roomId);
        else setTrouble('notAGame');
      }, SCAN_EVERY_MS);
    };

    start().catch(() => setTrouble('denied'));
    return () => {
      stopped = true;
      clearInterval(timer);
      for (const track of stream?.getTracks() ?? []) track.stop();
    };
  }, []);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('join.scan')}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-(--scrim) p-4 backdrop-blur-[6px]"
    >
      <video
        ref={video}
        muted
        playsInline
        className="aspect-square w-full max-w-100 rounded-lg border border-line object-cover"
      />
      <p className={trouble ? 'text-amber-300 text-sm' : 'text-fg-secondary text-sm'}>
        {t(`join.scanHint.${trouble ?? 'aim'}`)}
      </p>
      {/* A plain button under the camera: a corner one sits under the phone's notch. */}
      <Button size="lg" block icon="x" className="max-w-100" onClick={onClose}>
        {t('join.scanCancel')}
      </Button>
    </div>
  );
}
