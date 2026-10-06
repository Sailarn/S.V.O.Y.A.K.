import type { OpenQuestion, SeatView } from '@svoyak/protocol';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { Icon } from '@/components/core/Icon';

/** What a public-price cat is worth, and under which theme, told before it is given away. */
function PublicPrice({ open }: { open: Pick<OpenQuestion, 'secretPrice' | 'secretTheme'> }) {
  const { t } = useTranslation();
  const price = open.secretPrice;
  return (
    <>
      {open.secretTheme ? (
        <span className="text-fg-secondary">
          {t('board.secret.theme', { theme: open.secretTheme })}
        </span>
      ) : null}
      {price ? (
        <span className="font-bold font-mono text-gold-400 text-xl tabular-nums">
          {price.minimum === price.maximum
            ? price.minimum
            : t('board.secret.range', { minimum: price.minimum, maximum: price.maximum })}
        </span>
      ) : null}
    </>
  );
}

/** Drawn where the board was, from the moment a `secret` cell is picked until somebody has
 *  been chosen to answer it — `chooseAnswerer(pick)` (`docs/12-question-engine.md`). The
 *  question's own content stays out of it entirely: the table only learns what it is once
 *  the hand-over is done, the same surprise a real cat in the bag carries. */
export function SecretHandoff({
  open,
  pickerSeat,
  seats,
  canChoose,
  onChoose,
}: {
  /** The cat itself: its variant, and — for a public-price cat — what is being given. */
  open: Pick<OpenQuestion, 'kind' | 'secretPrice' | 'secretTheme' | 'secretKeepable'>;
  pickerSeat: number | null;
  seats: SeatView[];
  /** True for the picker and for the host — whoever may act. */
  canChoose: boolean;
  onChoose: (seat: number) => void;
}) {
  const { t } = useTranslation();
  const pickerName = seats.find((seat) => seat.seat === pickerSeat)?.name ?? '';
  // A cat the pack lets its picker keep lists them too (D-105).
  const choices = open.secretKeepable ? seats : seats.filter((seat) => seat.seat !== pickerSeat);

  return (
    <div className="flex h-full min-h-0 w-full flex-col items-center justify-center gap-4 overflow-y-auto p-3 text-center">
      <Icon name="package" size={48} />
      <div className="flex flex-col gap-1">
        <span className="font-display font-bold text-xl tracking-display">
          {t(`board.secret.titles.${open.kind}`)}
        </span>
        {open.kind === 'secretPublicPrice' ? <PublicPrice open={open} /> : null}
        <span className="text-fg-muted text-sm">
          {t(open.secretKeepable ? 'board.secret.handsOverOrKeeps' : 'board.secret.handsOver', {
            name: pickerName,
          })}
        </span>
      </div>
      {canChoose ? (
        <div className="flex flex-col items-center gap-2">
          <span className="sv-label">{t('board.secret.choose')}</span>
          <div className="flex flex-wrap justify-center gap-2">
            {choices.map((seat) => (
              <Button key={seat.seat} variant="secondary" onClick={() => onChoose(seat.seat)}>
                {seat.seat === pickerSeat ? t('board.secret.keep', { name: seat.name }) : seat.name}
              </Button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
