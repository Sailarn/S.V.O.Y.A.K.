import { attributeValue, type ItemPath, moduleCellOf, withAttribute } from '@svoyak/siq/document';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { cn } from '@/lib/cn';
import { CommitField, wholeNumber } from '@/screens/editor/fields';
import { ItemInfoFields } from '@/screens/editor/itemParts';
import { useItem, usePack } from '@/screens/editor/packEditing';
import { ModulePreviewDialog } from '@/screens/editor/preview/ModulePreviewDialog';
import { PreviewDialog } from '@/screens/editor/preview/PreviewDialog';
import { QuestionEditor } from '@/screens/editor/QuestionEditor';
import { asksSomething, QuestionSummary } from '@/screens/editor/QuestionSummary';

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
