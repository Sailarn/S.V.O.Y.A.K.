import type { ImportReport, PackSummary } from '@svoyak/siq';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/core/Badge';
import { Icon } from '@/components/core/Icon';
import { fileLabel } from '@/lib/fileLabel';

const BYTES_IN_MB = 1024 * 1024;
/** Enough to show the shape of the problem without turning into a wall of file names. */
const WARNINGS_SHOWN = 4;

export function megabytes(bytes: number): string {
  return (bytes / BYTES_IN_MB).toFixed(1);
}

/** What is wrong with an uploaded pack, briefly — none of it a reason not to play it. */
export function Warnings({ report }: { report: ImportReport }) {
  const { t } = useTranslation();

  const lines = [
    ...report.missing.map((item) => ({
      tone: 'reject' as const,
      text: t('newGame.warnMissing', { path: fileLabel(item.path) }),
    })),
    ...report.external.map((item) => ({
      tone: 'warn' as const,
      text: t('newGame.warnExternal', { url: fileLabel(item.url, 36) }),
    })),
    ...report.failed.map((item) => ({
      tone: 'reject' as const,
      text: t('newGame.warnFailed', { url: fileLabel(item.url, 36), reason: item.reason }),
    })),
    ...report.oversize.map((item) => ({
      tone: item.leftOut ? ('reject' as const) : ('warn' as const),
      text: t(item.leftOut ? 'newGame.warnLeftOut' : 'newGame.warnOversize', {
        path: fileLabel(item.entry),
        size: megabytes(item.bytes),
        limit: megabytes(item.limit),
      }),
    })),
  ];

  const fetched =
    report.fetched.length > 0 ? (
      <p className="flex items-center gap-2 text-sm text-green-300">
        <Icon name="check" size={16} />
        {t('newGame.fetchedCount', { count: report.fetched.length })}
      </p>
    ) : null;

  if (lines.length === 0) {
    return (
      <div className="flex flex-col gap-2">
        {fetched}
        <p className="flex items-center gap-2 text-sm text-green-300">
          <Icon name="check" size={16} />
          {t('newGame.packClean')}
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {fetched}
      {lines.slice(0, WARNINGS_SHOWN).map((line) => (
        <p
          key={line.text}
          className={`text-sm wrap-anywhere ${line.tone === 'reject' ? 'text-red-300' : 'text-amber-300'}`}
        >
          {line.text}
        </p>
      ))}
      {lines.length > WARNINGS_SHOWN ? (
        <p className="text-sm text-fg-muted">
          {t('newGame.warnMore', { count: lines.length - WARNINGS_SHOWN })}
        </p>
      ) : null}
      <p className="text-sm text-fg-muted">{t('newGame.warningsAreNotBlocking')}</p>
    </div>
  );
}

/** What an uploaded pack holds: its name, authors, rounds and special questions. */
export function PackOverview({ summary }: { summary: PackSummary }) {
  const { t } = useTranslation();
  const specials = Object.entries(summary.specials);

  return (
    <div className="flex flex-col gap-3">
      <span className="font-display text-md font-bold tracking-display">{summary.name}</span>
      <span className="text-sm text-fg-muted">
        {summary.authors.join(', ')}
        {summary.authors.length > 0 ? ' · ' : ''}
        {t('newGame.questionsCount', { count: summary.questions })}
      </span>

      <div className="flex flex-col gap-1">
        {summary.rounds.map((round) => (
          <div key={`${round.name}-${round.kind}`} className="flex items-baseline gap-2 text-sm">
            <span className="min-w-20 font-semibold">
              {round.kind === 'final'
                ? t('newGame.finalRound')
                : t('newGame.round', { name: round.name })}
            </span>
            <span className="text-fg-muted">
              {t('newGame.themesCount', { count: round.themes })} ·{' '}
              {t('newGame.questionsCount', { count: round.questions })}
            </span>
          </div>
        ))}
      </div>

      {specials.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {specials.map(([kind, count]) => (
            <Badge key={kind} tone="neutral">
              {t(`newGame.special.${kind}`)} · {count}
            </Badge>
          ))}
        </div>
      ) : null}
    </div>
  );
}
