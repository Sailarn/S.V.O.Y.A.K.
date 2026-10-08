import {
  attributeValue,
  cloneItem,
  type ItemPath,
  infoOf,
  insertItem,
  itemAt,
  itemCount,
  moveItem,
  newQuestion,
  newRound,
  newTheme,
  nextPrice,
  outlineOf,
  type QuestionOutline,
  type RoundOutline,
  removeItem,
  type ThemeOutline,
  tagsOf,
  updateItem,
  withAttribute,
  withInfo,
  withOptionalAttribute,
  withRoundPrices,
  withTags,
  withThemePrices,
} from '@svoyak/siq/document';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { IconButton } from '@/components/core/IconButton';
import { Switch } from '@/components/forms/Switch';
import {
  CommitField,
  CommitLines,
  InfoFields,
  PricesForm,
  wholeNumber,
} from '@/screens/editor/fields';
import { PackContext, type PackEditing, useItem, usePack } from '@/screens/editor/packEditing';
import { QuestionEditor } from '@/screens/editor/QuestionEditor';
import { TreeNode } from '@/screens/editor/TreeNode';
import { type EditorPack, mediaFile, mediaNames, useEditor } from '@/state/editor';

/** Add (when the item has children), up, down, duplicate, delete. Deleting asks nothing:
 *  undo is there (D-119). */
function ItemActions({
  path,
  addLabel,
  onAdd,
}: {
  path: ItemPath;
  addLabel?: string;
  onAdd?: () => void;
}) {
  const { t } = useTranslation();
  const { document, change } = usePack();
  const index = path.at(-1) ?? 0;
  const siblings = itemCount(document, path.slice(0, -1));
  return (
    <>
      {onAdd && addLabel ? (
        <IconButton icon="plus" size="sm" variant="quiet" label={addLabel} onClick={onAdd} />
      ) : null}
      <IconButton
        icon="chevron-up"
        size="sm"
        variant="quiet"
        label={t('editor.tree.moveUp')}
        disabled={index === 0}
        onClick={() => change(moveItem(document, path, -1))}
      />
      <IconButton
        icon="chevron-down"
        size="sm"
        variant="quiet"
        label={t('editor.tree.moveDown')}
        disabled={index >= siblings - 1}
        onClick={() => change(moveItem(document, path, 1))}
      />
      <IconButton
        icon="copy"
        size="sm"
        variant="quiet"
        label={t('editor.tree.clone')}
        onClick={() => change(cloneItem(document, path))}
      />
      <IconButton
        icon="trash"
        size="sm"
        variant="danger"
        label={t('editor.tree.delete')}
        onClick={() => change(removeItem(document, path))}
      />
    </>
  );
}

function NameField({ path, label }: { path: ItemPath; label: string }) {
  const { changeItem } = usePack();
  const item = useItem(path);
  const name = item ? (attributeValue(item, 'name') ?? '') : '';
  return (
    <CommitField
      key={name}
      label={label}
      value={name}
      onCommit={(value) => changeItem(path, (element) => withAttribute(element, 'name', value))}
    />
  );
}

function ItemInfoFields({ path }: { path: ItemPath }) {
  const { changeItem } = usePack();
  const item = useItem(path);
  if (!item) return null;
  return (
    <InfoFields
      info={infoOf(item)}
      onChange={(info) => changeItem(path, (element) => withInfo(element, info))}
    />
  );
}

function Untitled({ name }: { name: string }) {
  const { t } = useTranslation();
  return name ? (
    <span className="truncate">{name}</span>
  ) : (
    <span className="text-fg-disabled italic">{t('editor.tree.untitled')}</span>
  );
}

function QuestionNode({ path, question }: { path: ItemPath; question: QuestionOutline }) {
  const { t } = useTranslation();
  const { changeItem } = usePack();
  const price = String(question.price);
  return (
    <TreeNode
      path={path}
      title={
        <>
          <span className="w-12 shrink-0 font-mono text-gold-400 text-sm tabular-nums">
            {price}
          </span>
          {question.filled ? (
            <span className="truncate text-fg-secondary text-sm">{question.preview}</span>
          ) : (
            <span className="text-fg-disabled text-sm italic">{t('editor.tree.empty')}</span>
          )}
        </>
      }
      actions={<ItemActions path={path} />}
      details={
        <>
          <CommitField
            key={price}
            label={t('editor.tree.price')}
            value={price}
            inputMode="numeric"
            accept={wholeNumber}
            className="w-32"
            onCommit={(value) =>
              changeItem(path, (element) => withAttribute(element, 'price', value))
            }
          />
          <QuestionEditor path={path} />
          <ItemInfoFields path={path} />
        </>
      }
    />
  );
}

function ThemeNode({
  path,
  theme,
  final,
}: {
  path: ItemPath;
  theme: ThemeOutline;
  final: boolean;
}) {
  const { t } = useTranslation();
  const { document, change, changeItem } = usePack();
  const addQuestion = () => {
    const price = nextPrice(
      theme.questions.map((question) => question.price),
      final,
    );
    change(insertItem(document, path, theme.questions.length, newQuestion(price)));
  };
  return (
    <TreeNode
      path={path}
      title={
        <span className="font-semibold">
          <Untitled name={theme.name} />
        </span>
      }
      actions={
        <ItemActions path={path} addLabel={t('editor.tree.addQuestion')} onAdd={addQuestion} />
      }
      details={
        <>
          <NameField path={path} label={t('editor.tree.themeName')} />
          <PricesForm
            onApply={(base, step) =>
              changeItem(path, (element) => withThemePrices(element, base, step))
            }
          />
          <ItemInfoFields path={path} />
        </>
      }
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
  const { document, change, changeItem } = usePack();
  const addTheme = () => change(insertItem(document, path, round.themes.length, newTheme('', [])));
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
      actions={<ItemActions path={path} addLabel={t('editor.tree.addTheme')} onAdd={addTheme} />}
      details={
        <>
          <NameField path={path} label={t('editor.tree.roundName')} />
          <Switch
            label={t('editor.tree.finalRound')}
            checked={round.final}
            onChange={(final) =>
              changeItem(path, (element) =>
                withOptionalAttribute(element, 'type', final ? 'final' : ''),
              )
            }
          />
          <PricesForm
            onApply={(base, step) =>
              changeItem(path, (element) => withRoundPrices(element, base, step))
            }
          />
          <ItemInfoFields path={path} />
        </>
      }
    >
      {round.themes.map((theme, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: themes may share a name; a theme is its place in the round
        <ThemeNode key={index} path={[...path, index]} theme={theme} final={round.final} />
      ))}
    </TreeNode>
  );
}

/** The pack's own attributes; an empty one is removed, not kept empty (D-119). */
const PACK_ATTRIBUTES = ['date', 'publisher', 'difficulty', 'restriction', 'language'] as const;

function PackFields() {
  const { t } = useTranslation();
  const { document, changeItem } = usePack();
  const root = itemAt(document, []);
  if (!root) return null;
  return (
    <>
      <NameField path={[]} label={t('editor.tree.packName')} />
      <div className="grid grid-cols-2 gap-3">
        {PACK_ATTRIBUTES.map((name) => {
          const value = attributeValue(root, name) ?? '';
          return (
            <CommitField
              key={`${name}:${value}`}
              label={t(`editor.pack.${name}`)}
              value={value}
              accept={
                name === 'difficulty'
                  ? (draft) => (draft.trim() === '' ? '' : wholeNumber(draft))
                  : undefined
              }
              onCommit={(next) =>
                changeItem([], (element) => withOptionalAttribute(element, name, next))
              }
            />
          );
        })}
      </div>
      <CommitLines
        label={t('editor.pack.tags')}
        values={tagsOf(root)}
        onCommit={(tags) => changeItem([], (element) => withTags(element, tags))}
      />
      <ItemInfoFields path={[]} />
    </>
  );
}

/** SIQuester's tree view: the pack, its rounds, themes and questions, each opening into its
 *  properties (D-117). What is inside a question comes with the question editor. */
export function PackTree({ pack }: { pack: EditorPack }) {
  const { t } = useTranslation();
  const edit = useEditor((state) => state.edit);
  const addMedia = useEditor((state) => state.addMedia);
  const selectItem = useEditor((state) => state.selectItem);
  const moveTo = useEditor((state) => state.moveTo);
  const document = pack.history.present;
  const outline = useMemo(() => outlineOf(document), [document]);
  const editing = useMemo<PackEditing>(
    () => ({
      document,
      change: (next) => edit(pack.id, next),
      changeItem: (path, change) => edit(pack.id, updateItem(document, path, change)),
      media: {
        names: (kind) => mediaNames(pack, kind),
        file: (path) => mediaFile(pack, path),
        add: (kind, file) => addMedia(pack.id, kind, file),
      },
      packId: pack.id,
      selected: pack.selected,
      reveal: pack.reveal,
      select: (path) => selectItem(pack.id, path),
      dropHere: (piece, target) => void moveTo(piece.packId, piece.path, pack.id, target),
    }),
    [document, edit, addMedia, selectItem, moveTo, pack],
  );
  const addRound = () =>
    editing.change(
      insertItem(
        document,
        [],
        outline.rounds.length,
        newRound(t('editor.newPack.round', { number: outline.rounds.length + 1 }), false),
      ),
    );

  return (
    <PackContext.Provider value={editing}>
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
                onClick={addRound}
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
    </PackContext.Provider>
  );
}
