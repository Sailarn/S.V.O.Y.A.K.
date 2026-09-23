import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { parseScore } from '@/screens/game/parseScore';

/** The seat's score box, turned into a field while the host corrects scores (handoff:
 *  `PlayerCard` `editing`): no dialog and no confirmation — the host types over the number
 *  they are looking at. Enter or leaving the field keeps it; Escape, or anything that is not
 *  a whole number, puts the old one back. */
export function ScoreInput({
  name,
  value,
  onChange,
}: {
  name: string;
  value: number;
  onChange: (score: number) => void;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState(String(value));

  const commit = () => {
    const score = parseScore(draft);
    if (score === null || score === value) {
      setDraft(String(value));
      return;
    }
    onChange(score);
  };

  return (
    <input
      type="text"
      inputMode="numeric"
      value={draft}
      aria-label={t('tools.scores.field', { name })}
      onChange={(event) => setDraft(event.target.value)}
      onFocus={(event) => event.target.select()}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur();
        if (event.key === 'Escape') {
          setDraft(String(value));
          event.currentTarget.blur();
        }
      }}
      className="h-7 w-full rounded-[5px] border-2 border-accent bg-sunken text-center font-mono text-md font-bold tabular-nums outline-none focus:shadow-(--ring-focus)"
    />
  );
}
