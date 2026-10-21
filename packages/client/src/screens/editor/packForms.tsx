import type { ItemInfo } from '@svoyak/siq/document';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { Input } from '@/components/forms/Input';
import { CommitArea, CommitLines, wholeNumber } from '@/screens/editor/fields';

/** Authors, sources and comments, on any level of the pack. */
export function InfoFields({
  info,
  onChange,
}: {
  info: ItemInfo;
  onChange: (info: ItemInfo) => void;
}) {
  const { t } = useTranslation();
  return (
    <>
      <CommitLines
        label={t('editor.info.authors')}
        values={info.authors}
        onCommit={(authors) => onChange({ ...info, authors })}
      />
      <CommitLines
        label={t('editor.info.sources')}
        values={info.sources}
        onCommit={(sources) => onChange({ ...info, sources })}
      />
      <CommitArea
        key={info.comments}
        label={t('editor.info.comments')}
        value={info.comments}
        onCommit={(comments) => onChange({ ...info, comments })}
      />
    </>
  );
}

/** A theme's or a round's prices: the first, and the step between them. */
export function PricesForm({
  initial,
  onApply,
}: {
  /** Where the form starts, as both the first price and the step. */
  initial: number;
  onApply: (base: number, step: number) => void;
}) {
  const { t } = useTranslation();
  const [base, setBase] = useState(String(initial));
  const [step, setStep] = useState(String(initial));
  const baseValue = wholeNumber(base);
  const stepValue = wholeNumber(step);
  return (
    <fieldset className="flex flex-col gap-2 border-0 p-0">
      <legend className="mb-2 font-semibold font-ui text-fg-secondary text-xs/[1.2]">
        {t('editor.prices.title')}
      </legend>
      <div className="flex items-end gap-2">
        <Input
          label={t('editor.prices.base')}
          value={base}
          inputMode="numeric"
          className="w-28"
          onChange={(event) => setBase(event.target.value)}
        />
        <Input
          label={t('editor.prices.step')}
          value={step}
          inputMode="numeric"
          className="w-28"
          onChange={(event) => setStep(event.target.value)}
        />
        <Button
          size="sm"
          className="mb-1"
          disabled={baseValue === null || stepValue === null}
          onClick={() => onApply(Number(baseValue), Number(stepValue))}
        >
          {t('editor.prices.apply')}
        </Button>
      </div>
    </fieldset>
  );
}
