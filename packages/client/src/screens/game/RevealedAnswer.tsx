import type { OpenQuestion } from '@svoyak/protocol';
import { useTranslation } from 'react-i18next';
import { PromptItem } from '@/screens/game/PromptItem';

/** The right answer, shown once the host's verdict has closed the question — everyone
 *  sees the same reveal at the same time, whether it was earned or the table simply ran
 *  out of tries. */
export function RevealedAnswer({
  packId,
  reveal,
}: {
  packId: string;
  reveal: OpenQuestion['reveal'];
}) {
  const { t } = useTranslation();
  if (!reveal) return null;

  return (
    <div className="flex shrink-0 flex-col items-center gap-2 rounded-md border border-(--cell-border) bg-(--cell-bg) p-3 text-center">
      <span className="sv-label text-fg-muted">{t('board.reveal')}</span>
      {reveal.right.map((answer) => (
        <p key={answer} className="font-display font-bold text-gold-400 text-lg tracking-display">
          {answer}
        </p>
      ))}
      {reveal.content.map((item, index) => (
        // A fixed list off the pack, not one a player reorders — the same as the
        // question's own prompt.
        // biome-ignore lint/suspicious/noArrayIndexKey: see above.
        <PromptItem key={index} packId={packId} item={item} />
      ))}
      {reveal.comment ? (
        <p className="max-w-xl whitespace-pre-line text-fg-secondary text-sm">{reveal.comment}</p>
      ) : null}
    </div>
  );
}
