import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { type AmountLimits, amountWithin } from '@/components/forms/amount';
import { Input } from '@/components/forms/Input';

/** A stake or a price typed in: any amount from the lowest to the highest, taken to the
 *  nearest allowed step as it is typed, and written back that way when the field is left. A
 *  slider can't land on an exact amount when a score runs into the thousands. */
export function AmountField({
  limits,
  label,
  onAmount,
}: {
  limits: AmountLimits;
  label: string;
  onAmount: (amount: number) => void;
}) {
  const { t } = useTranslation();
  const [typed, setTyped] = useState(String(limits.lowest));

  return (
    <Input
      size="lg"
      type="text"
      inputMode="numeric"
      aria-label={label}
      value={typed}
      hint={t('board.amount.range', { lowest: limits.lowest, highest: limits.highest })}
      onFocus={(event) => event.target.select()}
      onChange={(event) => {
        setTyped(event.target.value);
        onAmount(amountWithin(event.target.value, limits));
      }}
      onBlur={() => setTyped(String(amountWithin(typed, limits)))}
    />
  );
}
