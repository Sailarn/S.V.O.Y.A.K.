import {
  attributeValue,
  outlineOf,
  type RoundOutline,
  rootOf,
  type ThemeOutline,
  withAttribute,
  withRoot,
} from '@svoyak/siq/document';
import { type ReactNode, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { IconButton } from '@/components/core/IconButton';
import { Input } from '@/components/forms/Input';
import { type EditorPack, useEditor } from '@/state/editor';

/** A field that commits on Enter or when it loses focus, like the host's score field: the
 *  editor records one step per change, not per key (D-113). */
function CommitField({
  label,
  value,
  onCommit,
}: {
  label: string;
  value: string;
  onCommit: (value: string) => void;
}) {
  const [draft, setDraft] = useState(value);
  const commit = () => {
    if (draft !== value) onCommit(draft);
  };
  return (
    <Input
      label={label}
      value={draft}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur();
        if (event.key === 'Escape') setDraft(value);
      }}
    />
  );
}

/** A row that opens and closes what is under it. */
function Branch({ label, children }: { label: ReactNode; children: ReactNode }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(true);
  return (
    <li className="flex flex-col">
      <div className="flex items-center gap-1">
        <IconButton
          icon={open ? 'chevron-down' : 'chevron-right'}
          size="sm"
          variant="quiet"
          label={open ? t('editor.tree.collapse') : t('editor.tree.expand')}
          aria-expanded={open}
          onClick={() => setOpen((was) => !was)}
        />
        {label}
      </div>
      {open ? <ul className="flex flex-col gap-0.5 pl-6">{children}</ul> : null}
    </li>
  );
}

function ThemeBranch({ theme }: { theme: ThemeOutline }) {
  const { t } = useTranslation();
  return (
    <Branch label={<span className="font-semibold text-fg">{theme.name}</span>}>
      {theme.questions.map((question, index) => (
        // A question has no name of its own; its place is its identity until phase 3 gives
        // rows stable ids for moving.
        // biome-ignore lint/suspicious/noArrayIndexKey: a question's place is what identifies it here
        <li key={index} className="flex items-baseline gap-3 py-1 pl-8 text-sm">
          <span className="w-12 shrink-0 font-mono text-gold-400 tabular-nums">
            {question.price}
          </span>
          {question.filled ? (
            <span className="truncate text-fg-secondary">{question.preview}</span>
          ) : (
            <span className="text-fg-disabled italic">{t('editor.tree.empty')}</span>
          )}
        </li>
      ))}
    </Branch>
  );
}

function RoundBranch({ round }: { round: RoundOutline }) {
  const { t } = useTranslation();
  return (
    <Branch
      label={
        <span className="font-display font-bold text-fg">
          {round.name}
          {round.final ? (
            <span className="ml-2 font-ui font-semibold text-gold-400 text-xs">
              {t('editor.tree.final')}
            </span>
          ) : null}
        </span>
      }
    >
      {round.themes.map((theme, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: themes may share a name; place identifies them until phase 3
        <ThemeBranch key={index} theme={theme} />
      ))}
    </Branch>
  );
}

/** SIQuester's tree view: the pack, its rounds, themes and questions. Phase 2 edits the
 *  pack's name; the rest is read only until phase 3. */
export function PackTree({ pack }: { pack: EditorPack }) {
  const { t } = useTranslation();
  const edit = useEditor((state) => state.edit);
  const document = pack.history.present;
  const outline = useMemo(() => outlineOf(document), [document]);
  const name = attributeValue(rootOf(document), 'name') ?? '';

  return (
    <div className="min-h-0 flex-1 overflow-y-auto p-4">
      <div className="mb-4 max-w-xl">
        <CommitField
          // A fresh field whenever the name changes under it (undo), so it never shows a stale draft.
          key={name}
          label={t('editor.tree.packName')}
          value={name}
          onCommit={(value) =>
            edit(pack.id, withRoot(document, withAttribute(rootOf(document), 'name', value)))
          }
        />
      </div>
      {outline.rounds.length === 0 ? (
        <p className="text-fg-muted text-sm">{t('editor.tree.noRounds')}</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {outline.rounds.map((round, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: rounds may share a name; place identifies them until phase 3
            <RoundBranch key={index} round={round} />
          ))}
        </ul>
      )}
    </div>
  );
}
