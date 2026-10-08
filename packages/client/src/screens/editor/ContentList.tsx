import {
  type ContentItemView,
  type ContentPlace,
  contentItemsAt,
  type ItemPath,
  type ItemPlacement,
  insertContentItem,
  itemView,
  type MediaItemKind,
  moveContentItem,
  newMediaItem,
  newTextItem,
  removeContentItem,
  updateContentItem,
  withItemPlacement,
  withItemSeconds,
  withItemText,
  withItemWait,
  type XmlElement,
} from '@svoyak/siq/document';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import type { IconName } from '@/components/core/Icon';
import { IconButton } from '@/components/core/IconButton';
import { Switch } from '@/components/forms/Switch';
import { CommitArea, CommitField, decimalNumber, SelectField } from '@/screens/editor/fields';
import { MediaMenu, MediaPreview } from '@/screens/editor/media';
import { useItem, usePack } from '@/screens/editor/packEditing';

const PLACEMENT_LABELS: Record<ItemPlacement, string> = {
  screen: 'editor.question.placementScreen',
  background: 'editor.question.placementBackground',
  replic: 'editor.question.placementReplic',
};
const PLACEMENTS = Object.keys(PLACEMENT_LABELS) as ItemPlacement[];

const MEDIA_BUTTONS: readonly { kind: MediaItemKind; label: string; icon: IconName }[] = [
  { kind: 'image', label: 'editor.question.addImage', icon: 'image' },
  { kind: 'audio', label: 'editor.question.addAudio', icon: 'volume-2' },
  { kind: 'video', label: 'editor.question.addVideo', icon: 'play' },
];

/** One item's own editor: what it shows, where, for how long, and whether the next waits. */
function ItemFields({
  view,
  onChange,
}: {
  view: ContentItemView;
  onChange: (change: (item: XmlElement) => XmlElement) => void;
}) {
  const { t } = useTranslation();
  const seconds = view.seconds === null ? '' : String(view.seconds);
  let body: ReactNode;
  if (view.kind === 'text') {
    body = (
      <CommitArea
        key={view.value}
        label={t('editor.question.itemText')}
        value={view.value}
        onCommit={(text) => onChange((item) => withItemText(item, text))}
      />
    );
  } else if (!view.inPack) {
    body = (
      <p className="text-fg-secondary text-sm">{t('editor.question.link', { url: view.value })}</p>
    );
  } else if (view.kind === 'html') {
    body = (
      <p className="text-fg-secondary text-sm">{t('editor.question.html', { name: view.value })}</p>
    );
  } else {
    body = <MediaPreview kind={view.kind} name={view.value} />;
  }

  return (
    <div className="flex flex-col gap-3">
      {body}
      <div className="grid grid-cols-[1fr_8rem] items-end gap-3">
        <SelectField
          label={t('editor.question.placement')}
          value={view.placement}
          options={PLACEMENTS.map((placement) => ({
            value: placement,
            label: t(PLACEMENT_LABELS[placement]),
          }))}
          onChange={(placement) => onChange((item) => withItemPlacement(item, placement))}
        />
        <CommitField
          key={seconds}
          label={t('editor.question.seconds')}
          value={seconds}
          inputMode="numeric"
          accept={(draft) => (draft.trim() === '' ? '' : decimalNumber(draft))}
          onCommit={(value) =>
            onChange((item) => withItemSeconds(item, value === '' ? null : Number(value)))
          }
        />
      </div>
      <Switch
        label={t('editor.question.wait')}
        checked={view.waitForFinish}
        onChange={(wait) => onChange((item) => withItemWait(item, wait))}
      />
    </div>
  );
}

/** The steps of a question's content (D-120): each one edited, moved and removed on its
 *  own, new ones added at the end. */
export function ContentList({
  path,
  place,
  title,
}: {
  path: ItemPath;
  place: ContentPlace;
  title: string;
}) {
  const { t } = useTranslation();
  const { changeItem } = usePack();
  const question = useItem(path);
  if (!question) return null;
  const items = contentItemsAt(question, place);
  const change = (edit: (question: XmlElement) => XmlElement) => changeItem(path, edit);

  return (
    <fieldset className="flex flex-col gap-2 rounded-md border border-line-subtle p-3">
      <legend className="px-1 font-semibold font-ui text-fg-secondary text-xs">{title}</legend>
      {items.map((item, index) => {
        const view = itemView(item);
        return (
          // biome-ignore lint/suspicious/noArrayIndexKey: a content item is its place in the list; it has no name
          <div key={index} className="flex gap-2 rounded-sm bg-surface-3 p-2">
            <span className="w-16 shrink-0 pt-1 font-semibold text-fg-muted text-xs uppercase">
              {view.kind}
            </span>
            <div className="min-w-0 flex-1">
              <ItemFields
                view={view}
                onChange={(edit) => change((each) => updateContentItem(each, place, index, edit))}
              />
            </div>
            <div className="flex shrink-0 flex-col gap-0.5">
              <IconButton
                icon="chevron-up"
                size="sm"
                variant="quiet"
                label={t('editor.question.moveUp')}
                disabled={index === 0}
                onClick={() => change((each) => moveContentItem(each, place, index, -1))}
              />
              <IconButton
                icon="chevron-down"
                size="sm"
                variant="quiet"
                label={t('editor.question.moveDown')}
                disabled={index === items.length - 1}
                onClick={() => change((each) => moveContentItem(each, place, index, 1))}
              />
              <IconButton
                icon="trash"
                size="sm"
                variant="danger"
                label={t('editor.question.remove')}
                onClick={() => change((each) => removeContentItem(each, place, index))}
              />
            </div>
          </div>
        );
      })}
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          icon="plus"
          onClick={() =>
            change((each) => insertContentItem(each, place, items.length, newTextItem('')))
          }
        >
          {t('editor.question.addText')}
        </Button>
        {MEDIA_BUTTONS.map(({ kind, label, icon }) => (
          <MediaMenu
            key={kind}
            kind={kind}
            label={t(label)}
            icon={icon}
            onChosen={(name) =>
              change((each) =>
                insertContentItem(each, place, items.length, newMediaItem(kind, name)),
              )
            }
          />
        ))}
      </div>
    </fieldset>
  );
}
