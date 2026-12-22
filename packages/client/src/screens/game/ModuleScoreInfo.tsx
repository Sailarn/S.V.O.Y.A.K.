import type { FeedDetail } from '@svoyak/protocol';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { InfoCard } from '@/screens/game/InfoCard';
import { parseScore } from '@/screens/game/parseScore';
import { scoreText, signed } from '@/screens/game/scoreText';

type ModuleScore = Extract<FeedDetail, { kind: 'moduleScore' }>;

/** The «i» behind a seat's points from a module cell (D-225): which cell, the module's own
 *  note, the score before and after — and, for the host, the points typed over, as a verdict
 *  is changed. Only that seat's score moves, by the difference. */
export function ModuleScoreInfo({
  entryId,
  scored,
  onChange,
}: {
  entryId: string;
  scored: ModuleScore;
  /** The host's change; absent for everyone else. */
  onChange?: (entryId: string, delta: number) => void;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState(String(scored.delta));
  const delta = parseScore(draft);

  return (
    <InfoCard trigger={{ label: t('feed.info.open'), icon: onChange ? 'pencil' : 'info' }}>
      {(close) => (
        <>
          <span className="font-semibold text-fg">
            {scored.subject} · {scored.theme} · {scored.price}
          </span>
          <span>
            {scored.reason ?? t('feed.info.module')}
            {scored.changed ? ` · ${t('feed.info.changed')}` : null}
          </span>
          <span className="font-mono tabular-nums">
            {scoreText(scored.before)} → {scoreText(scored.before + scored.delta)} (
            {signed(scored.delta)})
          </span>
          {onChange ? (
            <span className="flex flex-col gap-1.5 border-line-subtle border-t pt-1.5">
              <label className="flex flex-col gap-1">
                <span className="sv-label">{t('feed.info.changePoints')}</span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  onFocus={(event) => event.target.select()}
                  className="h-8 rounded-sm border border-line bg-sunken px-2 font-mono tabular-nums outline-none focus:border-accent"
                />
              </label>
              <Button
                variant="primary"
                size="sm"
                block
                disabled={delta === null || delta === scored.delta}
                onClick={() => {
                  if (delta === null) return;
                  onChange(entryId, delta);
                  close();
                }}
              >
                {t('feed.info.apply')}
              </Button>
            </span>
          ) : null}
        </>
      )}
    </InfoCard>
  );
}
