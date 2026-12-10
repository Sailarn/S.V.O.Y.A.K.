import { READING_SPEED } from '@svoyak/protocol';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ReadText } from '@/screens/parts/ReadText';

/** How long the whole line stays up before it is read again. */
const HOLD_MS = 1500;

/** A line of question read out at the chosen speed, over and over, so the host sees how
 *  fast the table will see it before the game is made. */
export function ReadingPreview({ speed = READING_SPEED.standard }: { speed?: number }) {
  const { t } = useTranslation();
  const line = t('newGame.readingSample');
  const [read, setRead] = useState(0);

  useEffect(() => {
    let frame = 0;
    let startedAt = performance.now();
    const readMs = (line.length / speed) * 1000;
    const tick = (now: number) => {
      if (now - startedAt > readMs + HOLD_MS) startedAt = now;
      setRead(Math.min(line.length, ((now - startedAt) / 1000) * speed));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [line, speed]);

  return (
    <figure className="m-0 flex flex-col gap-1 rounded-md border border-line bg-surface-2 p-3">
      <figcaption className="text-fg-muted text-xs">{t('newGame.readingPreview')}</figcaption>
      <p className="m-0 min-h-[3lh] font-semibold font-ui text-fg">
        <ReadText text={line} read={read} />
      </p>
    </figure>
  );
}
