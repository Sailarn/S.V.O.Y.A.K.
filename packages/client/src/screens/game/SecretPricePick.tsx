import type { SecretPriceState } from '@svoyak/protocol';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { Icon } from '@/components/core/Icon';
import { Slider } from '@/components/forms/Slider';
import { endsOnly, sliderStep } from '@/screens/game/priceChoice';

/** Drawn where the board was once a `secret` question has been handed over but its price
 *  is still open (D-58): whoever it was handed to — or the host, for them — names what it
 *  is worth before the question itself shows. The round's lowest-or-highest choice is two
 *  buttons; a real range is a slider and one confirm. */
export function SecretPricePick({
  price,
  answererName,
  canChoose,
  onChoose,
}: {
  price: SecretPriceState;
  answererName: string;
  /** True for the answerer and for the host — whoever may act. */
  canChoose: boolean;
  onChoose: (amount: number) => void;
}) {
  const { t } = useTranslation();
  const [amount, setAmount] = useState(price.minimum);
  const ends = endsOnly(price);

  return (
    <div className="flex h-full min-h-0 w-full flex-col items-center justify-center gap-4 overflow-y-auto p-3 text-center">
      <Icon name="package" size={48} />
      <div className="flex flex-col gap-1">
        <span className="font-display font-bold text-xl tracking-display">
          {t('board.secret.priceTitle')}
        </span>
        <span className="text-fg-muted text-sm">
          {t('board.secret.priceChoosing', { name: answererName })}
        </span>
      </div>
      {canChoose && ends ? (
        <div className="flex flex-wrap justify-center gap-2">
          {ends.map((end) => (
            <Button key={end} variant="secondary" size="lg" onClick={() => onChoose(end)}>
              {end}
            </Button>
          ))}
        </div>
      ) : null}
      {canChoose && !ends ? (
        <div className="flex w-full max-w-sm flex-col gap-3">
          <Slider
            value={amount}
            min={price.minimum}
            max={price.maximum}
            step={sliderStep(price)}
            aria-label={t('board.secret.priceTitle')}
            onChange={(event) => setAmount(Number(event.target.value))}
          />
          <Button variant="accept" block onClick={() => onChoose(amount)}>
            {t('board.secret.playFor', { amount })}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
