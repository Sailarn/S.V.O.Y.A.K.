import { Icon, type IconName } from '@/components/core/Icon';
import { cn } from '@/lib/cn';

const TONE = {
  // The game's own yellow: everything holds still (D-152).
  pause: 'bg-gold-400 text-ink-1000',
  // A seat's "answered, awaiting judgement" violet (handoff: PlayerCard): a verdict is being
  // looked at again.
  appeal: 'bg-(image:--player-answered) text-ink-000',
} as const;

/** A short line across the top of the stage saying the game stands still, and why — a
 *  snackbar, not a cover: the board, the question and the seats stay in view under it. */
export function StatusBanner({
  tone,
  icon,
  title,
  detail,
}: {
  tone: keyof typeof TONE;
  icon: IconName;
  title: string;
  detail?: string;
}) {
  return (
    <div className="pointer-events-none absolute inset-x-2 top-2 z-20 flex justify-center">
      <div
        role="status"
        className={cn(
          'flex max-w-full items-center gap-2 rounded-md px-3 py-1.5 font-semibold text-sm shadow-2',
          TONE[tone],
        )}
      >
        <Icon name={icon} size={16} />
        <span className="font-display uppercase tracking-display">{title}</span>
        {detail ? <span className="min-w-0 truncate font-normal">{detail}</span> : null}
      </div>
    </div>
  );
}
