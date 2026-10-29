import {
  attributeValue,
  itemAt,
  tagsOf,
  withOptionalAttribute,
  withTags,
} from '@svoyak/siq/document';
import { useTranslation } from 'react-i18next';
import { CommitField, CommitLines, SelectField, wholeNumber } from '@/screens/editor/fields';
import { ItemInfoFields, NameField } from '@/screens/editor/itemParts';
import { usePack } from '@/screens/editor/packEditing';
import { languageOptions } from '@/screens/editor/packLanguage';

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
