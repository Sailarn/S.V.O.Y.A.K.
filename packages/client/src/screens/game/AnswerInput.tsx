import type { OpenQuestion } from '@svoyak/protocol';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { Input } from '@/components/forms/Input';
import { useServerTimeReached } from '@/lib/useServerTimeReached';
import { serverNow } from '@/net/connection';
import { mayWrite } from '@/screens/game/writing';

const MAX_ANSWER = 200;

/** A player's own typed answer (D-72): answer, then send — again, if they change their
 *  mind, until the clock runs out. Nobody else at the table sees it before the host judges
 *  it. When the clock runs out the field locks, and whatever is typed but not yet sent goes
 *  in as it stands: an answer never dies in a draft. */
export function AnswerInput({
  open,
  seat,
  onSubmit,
  inputMode,
}: {
  open: OpenQuestion;
  seat: number;
  onSubmit: (text: string) => void;
  /** The phone's keyboard for it: `decimal` brings up the number pad for a number question. */
  inputMode?: 'decimal';
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState('');
  const sent = open.answers[seat] ?? null;
  const timeUp = useServerTimeReached(open.answerDeadline);
  const writable = !timeUp && mayWrite(open, { seat, now: serverNow() });
  const unsent = draft.trim() !== '' && draft.trim() !== sent;

  // The clock just ran out on an answer still in the field: it goes in as it is.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only the moment time is up.
  useEffect(() => {
    if (timeUp && unsent) onSubmit(draft.trim());
  }, [timeUp]);

  return (
    <form
      className="flex w-full shrink-0 flex-col gap-1.5"
      onSubmit={(event) => {
        event.preventDefault();
        if (writable && draft.trim() !== '') onSubmit(draft.trim());
      }}
    >
      <div className="flex items-end gap-2">
        <Input
          className="min-w-0 flex-1"
          value={draft}
          maxLength={MAX_ANSWER}
          inputMode={inputMode}
          disabled={!writable}
          placeholder={writable ? t('board.write.placeholder') : t('board.write.closed')}
          aria-label={t('board.write.label')}
          onChange={(event) => setDraft(event.target.value)}
        />
        <Button type="submit" variant="primary" icon="send" disabled={!writable || !unsent}>
          {t('board.write.send')}
        </Button>
      </div>
      {sent ? (
        <span className="text-fg-muted text-sm">{t('board.write.sent', { answer: sent })}</span>
      ) : null}
    </form>
  );
}
