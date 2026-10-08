import { outlineOf } from '@svoyak/siq/document';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';
import { QuestionProperties } from '@/screens/editor/PackTree';
import { usePack } from '@/screens/editor/packEditing';

/** SIQuester's tiles, as our board (D-121): each round a block, its themes as rows, their
 *  questions as price tiles. A tile opens its question in the panel on the right. */
export function TilesView() {
  const { t } = useTranslation();
  const { document, selected, select } = usePack();
  const outline = useMemo(() => outlineOf(document), [document]);
  const question = selected?.length === 3 ? selected : null;

  return (
    <div className="flex min-h-0 flex-1">
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {outline.rounds.map((round, roundIndex) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: rounds may share a name; a round is its place
          <section key={roundIndex} className="mb-6">
            <h2 className="mb-2 font-bold font-display text-fg">
              {round.name || t('editor.tree.untitled')}
              {round.final ? (
                <span className="ml-2 font-semibold font-ui text-gold-400 text-xs">
                  {t('editor.tree.final')}
                </span>
              ) : null}
            </h2>
            <div className="flex flex-col gap-1">
              {round.themes.map((theme, themeIndex) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: themes may share a name; a theme is its place
                <div key={themeIndex} className="flex items-stretch gap-1">
                  <span className="flex w-48 shrink-0 items-center truncate rounded-sm bg-surface-2 px-3 py-2 font-semibold text-fg-secondary text-sm">
                    {theme.name || t('editor.tree.untitled')}
                  </span>
                  {theme.questions.map((each, questionIndex) => {
                    const path = [roundIndex, themeIndex, questionIndex];
                    const current =
                      question?.[0] === roundIndex &&
                      question[1] === themeIndex &&
                      question[2] === questionIndex;
                    return (
                      <button
                        // biome-ignore lint/suspicious/noArrayIndexKey: a question is its place in the theme
                        key={questionIndex}
                        type="button"
                        aria-pressed={current}
                        title={each.preview || t('editor.tree.empty')}
                        className={cn(
                          'w-20 shrink-0 cursor-pointer rounded-sm border font-bold font-mono tabular-nums',
                          each.filled
                            ? 'border-line bg-surface-3 text-gold-400'
                            : 'border-line-subtle border-dashed bg-transparent text-fg-disabled',
                          current && 'border-gold-300 shadow-[0_0_0_2px_var(--accent)]',
                        )}
                        onClick={() => select(path)}
                      >
                        {each.price}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
      <aside className="flex w-[30rem] shrink-0 flex-col gap-3 overflow-y-auto border-line-subtle border-l bg-surface-2 p-4">
        {question ? (
          <QuestionProperties key={question.join('.')} path={question} />
        ) : (
          <p className="text-fg-muted text-sm">{t('editor.tiles.choose')}</p>
        )}
      </aside>
    </div>
  );
}
