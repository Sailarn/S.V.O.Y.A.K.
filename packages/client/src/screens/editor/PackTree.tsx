import {
  type ItemPath,
  outlineOf,
  type QuestionOutline,
  type RoundOutline,
  type ThemeOutline,
} from '@svoyak/siq/document';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { IconButton } from '@/components/core/IconButton';
import { RoundProperties, SequentialMark, ThemeProperties } from '@/screens/editor/GroupProperties';
import { ItemActions, Untitled, useAddItems } from '@/screens/editor/itemParts';
import { PackFields } from '@/screens/editor/PackFields';
import { usePack } from '@/screens/editor/packEditing';
import { QuestionProperties } from '@/screens/editor/QuestionProperties';
import { TreeNode } from '@/screens/editor/TreeNode';

function QuestionNode({ path, question }: { path: ItemPath; question: QuestionOutline }) {
  const { t } = useTranslation();
  return (
    <TreeNode
      path={path}
      title={
        <>
          <span className="w-12 shrink-0 font-mono text-gold-400 text-sm tabular-nums">
            {question.price}
          </span>
          {question.filled ? (
            <span className="truncate text-fg-secondary text-sm">{question.preview}</span>
          ) : (
            <span className="text-fg-disabled text-sm italic">{t('editor.tree.empty')}</span>
          )}
        </>
      }
      actions={<ItemActions path={path} />}
      details={<QuestionProperties path={path} />}
    />
  );
}

function ThemeNode({ path, theme }: { path: ItemPath; theme: ThemeOutline }) {
  const { t } = useTranslation();
  const add = useAddItems();
  return (
    <TreeNode
      path={path}
      title={
        <span className="flex items-center gap-2 font-semibold">
          <Untitled name={theme.name} />
          {theme.sequential ? <SequentialMark /> : null}
        </span>
      }
      actions={
        <ItemActions
          path={path}
          addLabel={t('editor.tree.addQuestion')}
          onAdd={() => add.question(path)}
        />
      }
      details={<ThemeProperties path={path} />}
    >
      {theme.questions.map((question, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a question is its place in the theme; it has no name
        <QuestionNode key={index} path={[...path, index]} question={question} />
      ))}
    </TreeNode>
  );
}

function RoundNode({ path, round }: { path: ItemPath; round: RoundOutline }) {
  const { t } = useTranslation();
  const add = useAddItems();
  return (
    <TreeNode
      path={path}
      defaultOpen
      title={
        <span className="flex min-w-0 items-baseline gap-2 font-bold font-display">
          <Untitled name={round.name} />
          {round.final ? (
            <span className="font-semibold font-ui text-gold-400 text-xs">
              {t('editor.tree.final')}
            </span>
          ) : null}
        </span>
      }
      actions={
        <ItemActions
          path={path}
          addLabel={t('editor.tree.addTheme')}
          onAdd={() => add.theme(path)}
        />
      }
      details={<RoundProperties path={path} />}
    >
      {round.themes.map((theme, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: themes may share a name; a theme is its place in the round
        <ThemeNode key={index} path={[...path, index]} theme={theme} />
      ))}
    </TreeNode>
  );
}

/** SIQuester's tree view: the pack, its rounds, themes and questions, each opening into its
 *  properties (D-117). What is inside a question comes with the question editor. */
export function PackTree() {
  const { t } = useTranslation();
  const { document } = usePack();
  const outline = useMemo(() => outlineOf(document), [document]);
  const add = useAddItems();

  return (
    <div className="min-h-0 flex-1 overflow-y-auto p-4">
      <ul className="flex flex-col">
        <TreeNode
          path={[]}
          defaultOpen
          title={
            <span className="font-bold font-display text-lg">
              <Untitled name={outline.name} />
            </span>
          }
          actions={
            <IconButton
              icon="plus"
              size="sm"
              variant="quiet"
              label={t('editor.tree.addRound')}
              onClick={add.round}
            />
          }
          details={<PackFields />}
        >
          {outline.rounds.length === 0 ? (
            <li className="py-2 pl-9 text-fg-muted text-sm">{t('editor.tree.noRounds')}</li>
          ) : (
            outline.rounds.map((round, index) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: rounds may share a name; a round is its place in the pack
              <RoundNode key={index} path={[index]} round={round} />
            ))
          )}
        </TreeNode>
      </ul>
    </div>
  );
}
