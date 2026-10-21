import { outlineOf } from '@svoyak/siq/document';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { IconButton } from '@/components/core/IconButton';
import { cn } from '@/lib/cn';
import { SequentialMark, useAddItems } from '@/screens/editor/PackTree';
import { usePack } from '@/screens/editor/packEditing';
import { AddTile, PieceButton, SelectedProperties } from '@/screens/editor/TilePieces';
import { useEditor } from '@/state/editor';

const NONE_COLLAPSED: ReadonlySet<number> = new Set();
/** SIQuester's tiles, as our board (D-121, D-124): each round a block, its themes as rows,
 *  their questions as price tiles. A tile, a theme, a round or the pack's title opens its
 *  properties in the panel on the right; «+» adds a question, a theme or a round. A round
 *  folds to its title, and the round of the selection is marked along its edge (D-127). */
export function TilesView() {
  const { t } = useTranslation();
  const { document, packId, selected } = usePack();
  const collapsed =
    useEditor((state) => state.packs.find((pack) => pack.id === packId)?.collapsedRounds) ??
    NONE_COLLAPSED;
  const toggleRound = useEditor((state) => state.toggleRound);
  const add = useAddItems();
  const outline = useMemo(() => outlineOf(document), [document]);

  return (
    <div className="flex min-h-0 flex-1">
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        <PieceButton
          path={[]}
          className="mb-4 cursor-pointer rounded-sm border border-transparent bg-transparent px-2 py-1 text-left font-bold font-display text-fg text-xl"
        >
          {outline.name || t('editor.tree.untitled')}
        </PieceButton>
        {outline.rounds.map((round, roundIndex) => {
          const folded = collapsed.has(roundIndex);
          const focused = selected?.[0] === roundIndex;
          return (
            <section
              // biome-ignore lint/suspicious/noArrayIndexKey: rounds may share a name; a round is its place
              key={roundIndex}
              aria-current={focused ? 'true' : undefined}
              className={cn(
                'mb-6 border-l-2 pl-3',
                focused ? 'border-gold-400' : 'border-transparent',
              )}
            >
              <div className="mb-2 flex items-center gap-1">
                <IconButton
                  icon={folded ? 'chevron-right' : 'chevron-down'}
                  size="sm"
                  variant="quiet"
                  label={folded ? t('editor.tree.expand') : t('editor.tree.collapse')}
                  aria-expanded={!folded}
                  onClick={() => toggleRound(packId, roundIndex)}
                />
                <PieceButton
                  path={[roundIndex]}
                  className="cursor-pointer rounded-sm border border-transparent bg-transparent px-2 py-1 text-left font-bold font-display text-fg"
                >
                  {round.name || t('editor.tree.untitled')}
                  {round.final ? (
                    <span className="ml-2 font-semibold font-ui text-gold-400 text-xs">
                      {t('editor.tree.final')}
                    </span>
                  ) : null}
                </PieceButton>
                {folded ? (
                  <span className="text-fg-muted text-sm">
                    {t('editor.tiles.folded', {
                      themes: round.themes.length,
                      questions: round.themes.reduce(
                        (sum, theme) => sum + theme.questions.length,
                        0,
                      ),
                    })}
                  </span>
                ) : null}
              </div>
              {folded ? null : (
                <div className="flex flex-col gap-1">
                  {round.themes.map((theme, themeIndex) => (
                    // biome-ignore lint/suspicious/noArrayIndexKey: themes may share a name; a theme is its place
                    <div key={themeIndex} className="flex items-stretch gap-1">
                      <PieceButton
                        path={[roundIndex, themeIndex]}
                        className="w-48 shrink-0 cursor-pointer truncate rounded-sm border border-transparent bg-surface-2 px-3 py-2 text-left font-semibold text-fg-secondary text-sm"
                      >
                        <span className="flex items-center gap-2">
                          <span className="truncate">
                            {theme.name || t('editor.tree.untitled')}
                          </span>
                          {theme.sequential ? <SequentialMark /> : null}
                        </span>
                      </PieceButton>
                      {theme.questions.map((each, questionIndex) => (
                        <PieceButton
                          // biome-ignore lint/suspicious/noArrayIndexKey: a question is its place in the theme
                          key={questionIndex}
                          path={[roundIndex, themeIndex, questionIndex]}
                          title={each.preview || t('editor.tree.empty')}
                          className={cn(
                            'w-20 shrink-0 cursor-pointer rounded-sm border font-bold font-mono tabular-nums',
                            each.filled
                              ? 'border-line bg-surface-3 text-gold-400'
                              : 'border-line-subtle border-dashed bg-transparent text-fg-disabled',
                          )}
                        >
                          {each.price}
                        </PieceButton>
                      ))}
                      <AddTile
                        label={t('editor.tree.addQuestion')}
                        target={[roundIndex, themeIndex]}
                        onClick={() => add.question([roundIndex, themeIndex])}
                      />
                    </div>
                  ))}
                  <AddTile
                    wide
                    label={t('editor.tree.addTheme')}
                    target={[roundIndex]}
                    onClick={() => add.theme([roundIndex])}
                  />
                </div>
              )}
            </section>
          );
        })}
        <AddTile wide label={t('editor.tree.addRound')} target={[]} onClick={add.round} />
      </div>
      <aside className="flex w-[30rem] shrink-0 flex-col gap-3 overflow-y-auto border-line-subtle border-l bg-surface-2 p-4">
        <SelectedProperties />
      </aside>
    </div>
  );
}
