import type { Pack } from '@svoyak/siq';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/core/Badge';
import { Icon } from '@/components/core/Icon';
import { IconButton } from '@/components/core/IconButton';
import { BarSpacer, Screen, ScreenBar, Wordmark } from '@/components/Screen';
import { cn } from '@/lib/cn';
import { useIndexable } from '@/lib/useIndexable';
import { fetchPack } from '@/net/packs';
import { QuestionRow } from '@/screens/inspector/QuestionRow';
import { ScreenTools } from '@/screens/parts/ScreenTools';

type Loading = { state: 'loading' } | { state: 'failed' } | { state: 'ready'; pack: Pack };

/** A key for one theme or question inside the whole pack, so only what was opened stays
 *  open while everything else stays shut — a pack has hundreds of questions. */
const keyOf = (round: number, theme: number, question?: number) =>
  `${round}.${theme}${question === undefined ? '' : `.${question}`}`;

/** The pack, opened up: round → theme → question, with every picture, clip and answer
 *  the host is about to play; a theme of one question (a final's) is one row. Read-only —
 *  the editor comes later and reuses this view. */
export function PackInspectorScreen({ packId, onClose }: { packId: string; onClose: () => void }) {
  const { t } = useTranslation();
  const [loading, setLoading] = useState<Loading>({ state: 'loading' });
  const [round, setRound] = useState(0);
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  useIndexable(false);

  useEffect(() => {
    let cancelled = false;
    fetchPack(packId)
      .then((pack) => !cancelled && setLoading({ state: 'ready', pack }))
      .catch(() => !cancelled && setLoading({ state: 'failed' }));
    return () => {
      cancelled = true;
    };
  }, [packId]);

  const toggle = (key: string) =>
    setOpen((current) => {
      const next = new Set(current);
      if (!next.delete(key)) next.add(key);
      return next;
    });

  /** Closing a theme closes the questions inside it, so reopening starts tidy. */
  const toggleTheme = (themeKey: string) =>
    setOpen((current) => {
      const next = new Set(current);
      if (!next.delete(themeKey)) {
        next.add(themeKey);
        return next;
      }
      for (const key of next) {
        if (key.startsWith(`${themeKey}.`)) next.delete(key);
      }
      return next;
    });

  const pack = loading.state === 'ready' ? loading.pack : null;
  const currentRound = pack?.rounds[round];

  return (
    <Screen>
      <ScreenBar>
        <IconButton
          icon="arrow-left"
          label={t('bar.back')}
          variant="quiet"
          size="sm"
          className="phone:size-10"
          onClick={onClose}
        />
        <Wordmark>{pack?.name ?? t('inspector.title')}</Wordmark>
        <BarSpacer />
        <ScreenTools />
        {pack ? (
          <Badge tone="neutral">{t('inspector.rounds', { count: pack.rounds.length })}</Badge>
        ) : null}
      </ScreenBar>

      {loading.state === 'loading' ? (
        <div className="flex flex-1 items-center justify-center gap-3 text-fg-muted">
          <Icon name="refresh-cw" size={20} className="motion-safe:animate-spin" />
          {t('inspector.loading')}
        </div>
      ) : null}

      {loading.state === 'failed' ? (
        <div className="flex flex-1 items-center justify-center p-6 text-center text-red-300">
          {t('inspector.gone')}
        </div>
      ) : null}

      {pack && currentRound ? (
        <>
          <div className="flex shrink-0 gap-1 overflow-x-auto border-b border-line-subtle px-3 py-2">
            {pack.rounds.map((item, index) => (
              <button
                key={`${item.name}-${item.kind}`}
                type="button"
                onClick={() => setRound(index)}
                className={cn(
                  'cursor-pointer rounded-sm px-3 py-2 text-sm font-semibold whitespace-nowrap',
                  index === round
                    ? 'bg-accent text-on-accent'
                    : 'text-fg-secondary hover:bg-white/6 hover:text-fg',
                )}
              >
                {item.kind === 'final'
                  ? t('newGame.finalRound')
                  : t('newGame.round', { name: item.name })}
              </button>
            ))}
          </div>

          <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-3">
            {currentRound.themes.map((theme, themeIndex) => {
              const themeKey = keyOf(round, themeIndex);
              const themeOpen = open.has(themeKey);
              const [only] = theme.questions;
              if (only && theme.questions.length === 1) {
                const questionKey = keyOf(round, themeIndex, 0);
                return (
                  <QuestionRow
                    key={questionKey}
                    packId={packId}
                    question={only}
                    theme={{ name: theme.name, comment: theme.comment }}
                    open={open.has(questionKey)}
                    onToggle={() => toggle(questionKey)}
                  />
                );
              }
              return (
                <section key={themeKey} className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => toggleTheme(themeKey)}
                    className="flex cursor-pointer items-center gap-3 rounded-md border border-line-subtle bg-surface-2 px-3 py-2 text-left hover:border-line"
                  >
                    <Icon
                      name="chevron-down"
                      size={16}
                      className={cn(
                        'text-fg-muted transition-transform',
                        !themeOpen && '-rotate-90',
                      )}
                    />
                    <span className="min-w-0 flex-1 truncate font-display text-sm font-semibold">
                      {theme.name}
                    </span>
                    <span className="text-xs text-fg-muted">
                      {t('newGame.questionsCount', { count: theme.questions.length })}
                    </span>
                  </button>

                  {themeOpen ? (
                    <div className="flex flex-col gap-1 pl-3 phone:pl-1">
                      {theme.comment ? (
                        <p className="text-sm text-fg-muted">{theme.comment}</p>
                      ) : null}
                      {theme.questions.map((question, questionIndex) => {
                        const questionKey = keyOf(round, themeIndex, questionIndex);
                        return (
                          <QuestionRow
                            key={questionKey}
                            packId={packId}
                            question={question}
                            open={open.has(questionKey)}
                            onToggle={() => toggle(questionKey)}
                          />
                        );
                      })}
                    </div>
                  ) : null}
                </section>
              );
            })}
          </div>
        </>
      ) : null}
    </Screen>
  );
}
