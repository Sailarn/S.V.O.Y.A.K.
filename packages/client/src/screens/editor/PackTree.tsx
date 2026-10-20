import {
  attributeValue,
  cloneItem,
  type ItemPath,
  infoOf,
  insertItem,
  isSequentialTheme,
  itemAt,
  itemCount,
  moduleCellOf,
  moveItem,
  newQuestion,
  newRound,
  newTheme,
  nextPrice,
  outlineOf,
  type QuestionOutline,
  type RoundOutline,
  removeItem,
  STANDARD_SHAPE,
  type ThemeOutline,
  tagsOf,
  themeQuestionOf,
  withAttribute,
  withInfo,
  withOptionalAttribute,
  withRoundPrices,
  withSequentialTheme,
  withTags,
  withThemePrices,
  withThemeQuestion,
} from '@svoyak/siq/document';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { Icon } from '@/components/core/Icon';
import { IconButton } from '@/components/core/IconButton';
import { Switch } from '@/components/forms/Switch';
import { cn } from '@/lib/cn';
import {
  CommitField,
  CommitLines,
  InfoFields,
  PricesForm,
  SelectField,
  wholeNumber,
} from '@/screens/editor/fields';
import { useItem, usePack } from '@/screens/editor/packEditing';
import { languageOptions } from '@/screens/editor/packLanguage';
import { ModulePreviewDialog } from '@/screens/editor/preview/ModulePreviewDialog';
import { PreviewDialog } from '@/screens/editor/preview/PreviewDialog';
import { QuestionEditor } from '@/screens/editor/QuestionEditor';
import { asksSomething, QuestionSummary } from '@/screens/editor/QuestionSummary';
import { TreeNode } from '@/screens/editor/TreeNode';

/** Add (when the item has children), up, down, duplicate, delete. Deleting asks nothing:
 *  undo is there (D-119). */
export function ItemActions({
  path,
  addLabel,
  onAdd,
  onRemoved,
}: {
  path: ItemPath;
  addLabel?: string;
  onAdd?: () => void;
  /** After this item is deleted: the tiles' panel lets go of it. */
  onRemoved?: () => void;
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
        onClick={() => {
          change(removeItem(document, path));
          onRemoved?.();
        }}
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

/** A question's properties, at a glance or in full (D-126): its price, everything inside
 *  it, its info. In the tree's row, and in the tiles view's panel. */
export function QuestionProperties({ path }: { path: ItemPath }) {
  const { t } = useTranslation();
  const { changeItem } = usePack();
  const question = useItem(path);
  const theme = useItem(path.slice(0, 2));
  const [previewing, setPreviewing] = useState(false);
  // At a glance first, each time a question is chosen; an empty one has nothing to glance at,
  // though a module cell does.
  const [full, setFull] = useState(
    () => question !== undefined && !asksSomething(question) && !moduleCellOf(question),
  );
  if (!question) return null;
  const price = attributeValue(question, 'price') ?? '0';
  const tab = (isFull: boolean, label: string) => (
    <button
      type="button"
      role="tab"
      aria-selected={full === isFull}
      className={cn(
        'cursor-pointer rounded-sm border-0 px-3 py-1 font-semibold text-sm',
        full === isFull ? 'bg-surface-3 text-fg' : 'bg-transparent text-fg-muted hover:text-fg',
      )}
      onClick={() => setFull(isFull)}
    >
      {label}
    </button>
  );
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <div role="tablist" className="flex gap-1 rounded-md bg-sunken p-1">
          {tab(false, t('editor.summary.brief'))}
          {tab(true, t('editor.summary.full'))}
        </div>
        <Button size="sm" icon="eye" className="ml-auto" onClick={() => setPreviewing(true)}>
          {t('editor.preview.open')}
        </Button>
      </div>
      {previewing && moduleCellOf(question) ? (
        <ModulePreviewDialog path={path} onClose={() => setPreviewing(false)} />
      ) : null}
      {previewing && !moduleCellOf(question) ? (
        <PreviewDialog
          path={path}
          theme={(theme && attributeValue(theme, 'name')) || t('editor.tree.untitled')}
          onClose={() => setPreviewing(false)}
        />
      ) : null}
      {full ? null : <QuestionSummary path={path} />}
      {full ? (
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
      ) : null}
    </>
  );
}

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

/** Adding a question, a theme or a round where an author asks for one: the tree's and the
 *  tiles' «+». A new question takes SIQuester's next price (D-119). */
export function useAddItems() {
  const { t } = useTranslation();
  const { document, change } = usePack();
  const pricesOf = (themePath: ItemPath) =>
    Array.from({ length: itemCount(document, themePath) }, (_, index) => {
      const question = itemAt(document, [...themePath, index]);
      return Number(question ? attributeValue(question, 'price') : 0) || 0;
    });
  return {
    question: (themePath: ItemPath) => {
      const round = itemAt(document, themePath.slice(0, 1));
      const final = round !== undefined && attributeValue(round, 'type') === 'final';
      const price = nextPrice(pricesOf(themePath), final);
      change(insertItem(document, themePath, itemCount(document, themePath), newQuestion(price)));
    },
    theme: (roundPath: ItemPath) =>
      change(insertItem(document, roundPath, itemCount(document, roundPath), newTheme('', []))),
    round: () => {
      const count = itemCount(document, []);
      change(
        insertItem(
          document,
          [],
          count,
          newRound(t('editor.newPack.round', { number: count + 1 }), false),
        ),
      );
    },
  };
}

/** SIGame's prices for a round: 100 and up by 100 in the first, 200 by 200 in the second,
 *  and so on — where the prices form starts for a round or a theme in it. */
function roundPriceStep(path: ItemPath): number {
  return STANDARD_SHAPE.basePrice * ((path[0] ?? 0) + 1);
}

/** The theme's question (D-129): the line its questions with only media are asked with. */
function ThemeQuestionField({ path }: { path: ItemPath }) {
  const { t } = useTranslation();
  const { document, change } = usePack();
  const theme = useItem(path);
  const line = theme ? themeQuestionOf(theme) : '';
  return (
    <div className="flex flex-col gap-1">
      <CommitField
        key={line}
        label={t('editor.tree.themeQuestion')}
        value={line}
        onCommit={(value) => change(withThemeQuestion(document, path, value))}
      />
      <p className="text-fg-muted text-xs">{t('editor.tree.themeQuestionHint')}</p>
    </div>
  );
}

/** The lock beside a theme played in order (D-128), in the tree and the tiles. */
export function SequentialMark() {
  const { t } = useTranslation();
  return (
    <span role="img" aria-label={t('editor.tree.sequential')} title={t('editor.tree.sequential')}>
      <Icon name="lock" size={14} className="shrink-0 text-gold-400" />
    </span>
  );
}

/** A theme's properties: its name, its questions' prices, its info. */
export function ThemeProperties({ path }: { path: ItemPath }) {
  const { t } = useTranslation();
  const { document, change, changeItem } = usePack();
  const theme = useItem(path);
  return (
    <>
      <NameField path={path} label={t('editor.tree.themeName')} />
      <ThemeQuestionField path={path} />
      <div className="flex flex-col gap-1">
        <Switch
          label={t('editor.tree.sequential')}
          checked={theme !== undefined && isSequentialTheme(theme)}
          onChange={(sequential) => change(withSequentialTheme(document, path, sequential))}
        />
        <p className="text-fg-muted text-xs">{t('editor.tree.sequentialHint')}</p>
      </div>
      <PricesForm
        initial={roundPriceStep(path)}
        onApply={(base, step) =>
          changeItem(path, (element) => withThemePrices(element, base, step))
        }
      />
      <ItemInfoFields path={path} />
    </>
  );
}

/** A round's properties: its name, whether it is the final, its prices, its info. */
export function RoundProperties({ path }: { path: ItemPath }) {
  const { t } = useTranslation();
  const { changeItem } = usePack();
  const round = useItem(path);
  const final = round !== undefined && attributeValue(round, 'type') === 'final';
  return (
    <>
      <NameField path={path} label={t('editor.tree.roundName')} />
      <Switch
        label={t('editor.tree.finalRound')}
        checked={final}
        onChange={(isFinal) =>
          changeItem(path, (element) =>
            withOptionalAttribute(element, 'type', isFinal ? 'final' : ''),
          )
        }
      />
      <PricesForm
        initial={roundPriceStep(path)}
        onApply={(base, step) =>
          changeItem(path, (element) => withRoundPrices(element, base, step))
        }
      />
      <ItemInfoFields path={path} />
    </>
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

/** The pack's own attributes; an empty one is removed, not kept empty (D-119). */
const PACK_ATTRIBUTES = ['date', 'publisher', 'difficulty', 'restriction'] as const;

/** The pack's own properties: its attributes, tags and info. */
export function PackFields() {
  const { t } = useTranslation();
  const { document, changeItem } = usePack();
  const root = itemAt(document, []);
  if (!root) return null;
  const language = attributeValue(root, 'language') ?? '';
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
        <SelectField
          label={t('editor.pack.language')}
          value={language}
          options={languageOptions(language, {
            none: t('editor.pack.languageNone'),
            other: t('editor.pack.languageOther'),
          })}
          onChange={(next) =>
            changeItem([], (element) => withOptionalAttribute(element, 'language', next))
          }
        />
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
