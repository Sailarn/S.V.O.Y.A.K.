import type { ContentItem, Question } from '@svoyak/siq';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/core/Badge';
import { Icon, type IconName } from '@/components/core/Icon';
import { cn } from '@/lib/cn';
import { MediaView } from '@/screens/inspector/MediaView';

const MEDIA_ICON: Record<string, IconName> = {
  image: 'image',
  audio: 'volume-2',
  video: 'maximize',
};

/** Items carry no id, so the key is what the item is: two identical items in one
 *  question would render identically anyway. */
function itemKey(item: ContentItem): string {
  return `${item.kind}:${item.placement}:${item.value}`;
}

function firstLine(items: readonly ContentItem[]): string {
  return items.find((item) => item.kind === 'text')?.value ?? '';
}

function mediaKinds(items: readonly ContentItem[]): string[] {
  return [...new Set(items.filter((item) => item.kind !== 'text').map((item) => item.kind))];
}

/** One question in the tree: what it costs, what it asks, what it carries. Answers are
 *  shown — this is the host's own screen. A theme of a single question (a final's) is shown
 *  as that question alone, headed by the theme's name instead of a price. */
export function QuestionRow({
  packId,
  question,
  theme,
  open,
  onToggle,
}: {
  packId: string;
  question: Question;
  theme?: { name: string; comment?: string | undefined };
  open: boolean;
  onToggle: () => void;
}) {
  const { t } = useTranslation();
  const everything = [...question.prompt, ...question.answerContent];

  return (
    <div className="rounded-md border border-line-subtle bg-surface-1">
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full cursor-pointer items-center gap-3 px-3 py-2 text-left hover:bg-white/4"
      >
        {theme ? (
          <span className="max-w-[45%] shrink-0 truncate font-display text-sm font-semibold">
            {theme.name}
          </span>
        ) : (
          <span className="min-w-12 font-display text-sm font-bold text-gold-400 tabular-nums">
            {question.price}
          </span>
        )}
        <span
          className={cn(
            'min-w-0 flex-1 truncate text-sm',
            theme && 'text-fg-muted',
            firstLine(question.prompt) === '' && 'text-fg-muted italic',
          )}
        >
          {firstLine(question.prompt) || t('inspector.mediaOnly')}
        </span>
        {mediaKinds(everything).map((kind) => (
          <Icon key={kind} name={MEDIA_ICON[kind] ?? 'image'} size={16} className="text-fg-muted" />
        ))}
        {question.kind !== 'simple' ? (
          <Badge tone="accent">{t(`newGame.special.${question.kind}`)}</Badge>
        ) : null}
        <Icon
          name="chevron-down"
          size={16}
          className={cn('text-fg-muted transition-transform', open && 'rotate-180')}
        />
      </button>

      {open ? (
        <div className="grid gap-3 border-t border-line-subtle px-3 py-3 desk:grid-cols-2">
          {theme?.comment ? (
            <p className="text-sm text-fg-muted desk:col-span-2">{theme.comment}</p>
          ) : null}
          <div className="flex min-w-0 flex-col gap-2">
            {question.prompt.map((item) => (
              <MediaView key={itemKey(item)} packId={packId} item={item} />
            ))}
          </div>

          <div className="flex min-w-0 flex-col gap-2 self-start rounded-md border border-[#35D07E4D] bg-[#35D07E0F] p-3">
            <span className="sv-label">{t('inspector.answer')}</span>
            {question.right.length > 0 ? (
              <p className="text-base font-semibold text-green-300">{question.right.join(' · ')}</p>
            ) : null}
            {question.answerContent.map((item) => (
              <MediaView key={itemKey(item)} packId={packId} item={item} />
            ))}
            {question.wrong.length > 0 ? (
              <p className="text-sm text-red-300">
                {t('inspector.wrongAnswers')}: {question.wrong.join(' · ')}
              </p>
            ) : null}
          </div>

          {question.options ? (
            <div className="flex flex-col gap-1 desk:col-span-2">
              <span className="sv-label">{t('inspector.options')}</span>
              {question.options.map((option) => (
                <p key={option.label} className="text-sm">
                  <span className="mr-2 font-semibold text-gold-300">{option.label}</span>
                  {option.content.map((item) => item.value).join(' ')}
                </p>
              ))}
            </div>
          ) : null}

          {question.comment ? (
            <p className="text-sm text-fg-muted desk:col-span-2">
              {t('inspector.note')}: {question.comment}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
