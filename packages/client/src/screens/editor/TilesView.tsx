import { type ItemPath, outlineOf } from '@svoyak/siq/document';
import { type ReactNode, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/core/Icon';
import { cn } from '@/lib/cn';
import {
  ItemActions,
  PackFields,
  QuestionProperties,
  RoundProperties,
  ThemeProperties,
  useAddItems,
} from '@/screens/editor/PackTree';
import { samePath, usePack } from '@/screens/editor/packEditing';

/** A «+» tile: adds a question to a theme, a theme to a round, a round to the pack. */
function AddTile({
  label,
  wide = false,
  onClick,
}: {
  label: string;
  wide?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      className={cn(
        'flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-sm border border-line-subtle border-dashed bg-transparent text-fg-muted text-sm hover:border-line hover:text-fg',
        wide ? 'w-48 px-3 py-2' : 'w-12',
      )}
      onClick={onClick}
    >
      <Icon name="plus" size={16} />
      {wide ? label : null}
    </button>
  );
}

/** What the panel on the right shows for the selected item: a question, a theme, a round, or
 *  the pack — and, for all but the pack, its actions with delete. */
function SelectedProperties() {
  const { t } = useTranslation();
  const { selected, select } = usePack();
  if (selected === null) return <p className="text-fg-muted text-sm">{t('editor.tiles.choose')}</p>;
  const key = selected.join('.');
  let properties: ReactNode;
  if (selected.length === 3) properties = <QuestionProperties key={key} path={selected} />;
  else if (selected.length === 2) properties = <ThemeProperties key={key} path={selected} />;
  else if (selected.length === 1) properties = <RoundProperties key={key} path={selected} />;
  else properties = <PackFields key={key} />;
  return (
    <>
      {selected.length > 0 ? (
        <div className="flex gap-0.5 self-end">
          <ItemActions path={selected} onRemoved={() => select(null)} />
        </div>
      ) : null}
      {properties}
    </>
  );
}

/** SIQuester's tiles, as our board (D-121, D-124): each round a block, its themes as rows,
 *  their questions as price tiles. A tile, a theme, a round or the pack's title opens its
 *  properties in the panel on the right; «+» adds a question, a theme or a round. */
export function TilesView() {
  const { t } = useTranslation();
  const { document, selected, select } = usePack();
  const add = useAddItems();
  const outline = useMemo(() => outlineOf(document), [document]);
  const isSelected = (path: ItemPath) => selected !== null && samePath(selected, path);
  const selectedStyle = 'border-gold-300 shadow-[0_0_0_2px_var(--accent)]';

  return (
    <div className="flex min-h-0 flex-1">
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        <button
          type="button"
          aria-pressed={isSelected([])}
          className={cn(
            'mb-4 cursor-pointer rounded-sm border border-transparent bg-transparent px-2 py-1 text-left font-bold font-display text-fg text-xl',
            isSelected([]) && selectedStyle,
          )}
          onClick={() => select([])}
        >
          {outline.name || t('editor.tree.untitled')}
        </button>
        {outline.rounds.map((round, roundIndex) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: rounds may share a name; a round is its place
          <section key={roundIndex} className="mb-6">
            <button
              type="button"
              aria-pressed={isSelected([roundIndex])}
              className={cn(
                'mb-2 cursor-pointer rounded-sm border border-transparent bg-transparent px-2 py-1 text-left font-bold font-display text-fg',
                isSelected([roundIndex]) && selectedStyle,
              )}
              onClick={() => select([roundIndex])}
            >
              {round.name || t('editor.tree.untitled')}
              {round.final ? (
                <span className="ml-2 font-semibold font-ui text-gold-400 text-xs">
                  {t('editor.tree.final')}
                </span>
              ) : null}
            </button>
            <div className="flex flex-col gap-1">
              {round.themes.map((theme, themeIndex) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: themes may share a name; a theme is its place
                <div key={themeIndex} className="flex items-stretch gap-1">
                  <button
                    type="button"
                    aria-pressed={isSelected([roundIndex, themeIndex])}
                    className={cn(
                      'w-48 shrink-0 cursor-pointer truncate rounded-sm border border-transparent bg-surface-2 px-3 py-2 text-left font-semibold text-fg-secondary text-sm',
                      isSelected([roundIndex, themeIndex]) && selectedStyle,
                    )}
                    onClick={() => select([roundIndex, themeIndex])}
                  >
                    {theme.name || t('editor.tree.untitled')}
                  </button>
                  {theme.questions.map((each, questionIndex) => {
                    const path = [roundIndex, themeIndex, questionIndex];
                    return (
                      <button
                        // biome-ignore lint/suspicious/noArrayIndexKey: a question is its place in the theme
                        key={questionIndex}
                        type="button"
                        aria-pressed={isSelected(path)}
                        title={each.preview || t('editor.tree.empty')}
                        className={cn(
                          'w-20 shrink-0 cursor-pointer rounded-sm border font-bold font-mono tabular-nums',
                          each.filled
                            ? 'border-line bg-surface-3 text-gold-400'
                            : 'border-line-subtle border-dashed bg-transparent text-fg-disabled',
                          isSelected(path) && selectedStyle,
                        )}
                        onClick={() => select(path)}
                      >
                        {each.price}
                      </button>
                    );
                  })}
                  <AddTile
                    label={t('editor.tree.addQuestion')}
                    onClick={() => add.question([roundIndex, themeIndex])}
                  />
                </div>
              ))}
              <AddTile
                wide
                label={t('editor.tree.addTheme')}
                onClick={() => add.theme([roundIndex])}
              />
            </div>
          </section>
        ))}
        <AddTile wide label={t('editor.tree.addRound')} onClick={add.round} />
      </div>
      <aside className="flex w-[30rem] shrink-0 flex-col gap-3 overflow-y-auto border-line-subtle border-l bg-surface-2 p-4">
        <SelectedProperties />
      </aside>
    </div>
  );
}
