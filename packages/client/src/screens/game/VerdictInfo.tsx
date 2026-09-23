import type { FeedDetail } from '@svoyak/protocol';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/core/Icon';
import { useCloseOnOutsidePress } from '@/lib/useCloseOnOutsidePress';
import { signed } from '@/screens/game/feedLine';

type Verdict = Extract<FeedDetail, { kind: 'verdict' }>;

/** The «i» behind a verdict line (handoff: ChatPanel — a score line stays one line, which
 *  question it came from sits behind an «i»): the question's theme and price, the verdict,
 *  and the score before and after. */
export function VerdictInfo({ verdict }: { verdict: Verdict }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const containerRef = useCloseOnOutsidePress<HTMLSpanElement>(open, close);

  return (
    <span ref={containerRef} className="relative inline-flex">
      <button
        type="button"
        aria-label={t('feed.info.open')}
        aria-expanded={open}
        onClick={() => setOpen((wasOpen) => !wasOpen)}
        className="flex size-5 cursor-pointer items-center justify-center rounded-full text-fg-muted hover:bg-white/8 hover:text-fg"
      >
        <Icon name="info" size={12} />
      </button>
      {open ? (
        <span
          role="dialog"
          className="absolute right-0 bottom-full z-20 mb-1 flex w-56 flex-col gap-1 rounded-md border border-line bg-surface-2 p-2 text-fg-secondary text-xs shadow-2"
        >
          <span className="font-semibold text-fg">
            {verdict.theme} · {verdict.price}
          </span>
          <span>
            {verdict.outcome === 'right' ? t('feed.info.right') : t('feed.info.wrong')}
            {verdict.multiplier === 1
              ? null
              : ` · ${t('feed.info.multiplier', { multiplier: verdict.multiplier })}`}
          </span>
          <span className="font-mono tabular-nums">
            {verdict.before} → {verdict.before + verdict.delta} ({signed(verdict.delta)})
          </span>
        </span>
      ) : null}
    </span>
  );
}
