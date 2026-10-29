import {
  attributeValue,
  cloneItem,
  type ItemPath,
  infoOf,
  insertItem,
  isFinalRound,
  itemAt,
  itemCount,
  moveItem,
  newQuestion,
  newRound,
  newTheme,
  nextPrice,
  priceOf,
  removeItem,
  withAttribute,
  withInfo,
} from '@svoyak/siq/document';
import { useTranslation } from 'react-i18next';
import { IconButton } from '@/components/core/IconButton';
import { CommitField, InfoFields } from '@/screens/editor/fields';
import { useItem, usePack } from '@/screens/editor/packEditing';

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

export function NameField({ path, label }: { path: ItemPath; label: string }) {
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

export function ItemInfoFields({ path }: { path: ItemPath }) {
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

export function Untitled({ name }: { name: string }) {
  const { t } = useTranslation();
  return name ? (
    <span className="truncate">{name}</span>
  ) : (
    <span className="text-fg-disabled italic">{t('editor.tree.untitled')}</span>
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
      return question ? priceOf(question) : 0;
    });
  return {
    question: (themePath: ItemPath) => {
      const round = itemAt(document, themePath.slice(0, 1));
      const final = round !== undefined && isFinalRound(round);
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
