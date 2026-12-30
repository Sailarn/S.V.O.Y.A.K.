import type { OpenQuestion, SeatView } from '@svoyak/protocol';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';
import { offText, visibleGuesses } from '@/screens/game/numberView';

/** A number question's guesses so far, each with whose it was: the wrong ones while the
 *  question runs, with whether the answer is higher or lower when the room plays with that
 *  hint; every one with how far off once the answer is shown (the host sees that throughout). */
export function NumberGuesses({ open, seats }: { open: OpenQuestion; seats: SeatView[] }) {
  const { t } = useTranslation();
  const guesses = visibleGuesses(open);
  if (guesses.length === 0) return null;
  return (
    <section className="flex shrink-0 flex-col gap-1" aria-label={t('board.number.guesses')}>
      <span className="font-ui text-fg-muted text-xs uppercase tracking-wide">
        {t('board.number.guesses')}
      </span>
      <ul className="flex flex-wrap gap-2">
        {guesses.map((guess) => (
          <li
            key={`${guess.seat}:${guess.value}`}
            className={cn(
              'flex items-baseline gap-1.5 rounded-md border px-2 py-1 text-sm',
              guess.right ? 'border-green-400 text-green-300' : 'border-line text-fg-secondary',
            )}
          >
            <span className="truncate">
              {seats.find(({ seat }) => seat === guess.seat)?.name ?? t('board.number.seat')}
            </span>
            <span className="font-mono font-bold tabular-nums">{guess.value}</span>
            {guess.off !== undefined ? (
              <span className="font-mono text-fg-muted text-xs tabular-nums">
                {offText(guess.off)}
              </span>
            ) : guess.hint ? (
              <span className="text-fg-muted text-xs">{t(`board.number.${guess.hint}`)}</span>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
