import { normaliseName } from '@svoyak/siq';
import { kindOfPath, type MediaItemKind, mediaUses, sharedRecords } from '@svoyak/siq/document';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { IconButton } from '@/components/core/IconButton';
import { cn } from '@/lib/cn';
import { usePack } from '@/screens/editor/packEditing';
import { type EditorPack, packFiles, useEditor } from '@/state/editor';

type Tab = MediaItemKind | 'authors' | 'sources';

const TABS: readonly { tab: Tab; label: string }[] = [
  { tab: 'image', label: 'editor.panel.images' },
  { tab: 'audio', label: 'editor.panel.audio' },
  { tab: 'video', label: 'editor.panel.video' },
  { tab: 'html', label: 'editor.panel.html' },
  { tab: 'authors', label: 'editor.panel.authors' },
  { tab: 'sources', label: 'editor.panel.sources' },
];

/** A file's size the way the person's language writes it: «1,2 МБ», «340 KB». */
function sizeOf(bytes: number, language: string): string {
  const megabytes = bytes >= 1_000_000;
  return new Intl.NumberFormat(language, {
    style: 'unit',
    unit: megabytes ? 'megabyte' : 'kilobyte',
    maximumFractionDigits: 1,
  }).format(megabytes ? bytes / 1_000_000 : Math.max(bytes / 1000, 0.1));
}

/** The pack's files of a kind: name, size, how often used; an unused one can be removed. */
function FileList({ pack, kind }: { pack: EditorPack; kind: MediaItemKind }) {
  const { t, i18n } = useTranslation();
  const { document } = usePack();
  const removeFile = useEditor((state) => state.removeFile);
  const uses = useMemo(() => {
    const counted = new Map<string, number>();
    for (const [path, count] of mediaUses(document)) counted.set(normaliseName(path), count);
    return counted;
  }, [document]);
  const files = packFiles(pack).filter((file) => kindOfPath(file.path) === kind);
  if (files.length === 0)
    return <p className="p-2 text-fg-muted text-sm">{t('editor.panel.empty')}</p>;

  return (
    <ul className="flex flex-col">
      {files.map((file) => {
        const used = uses.get(normaliseName(file.path)) ?? 0;
        const name = file.path.slice(file.path.indexOf('/') + 1);
        return (
          <li
            key={file.path}
            className="flex items-center gap-2 rounded-sm px-2 py-1 hover:bg-white/4"
          >
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-fg text-sm" title={name}>
                {name}
              </span>
              <span className={cn('text-xs', used ? 'text-fg-muted' : 'text-amber-300')}>
                {sizeOf(file.size, i18n.language)} ·{' '}
                {used ? t('editor.panel.uses', { count: used }) : t('editor.panel.unused')}
              </span>
            </div>
            <IconButton
              icon="trash"
              size="sm"
              variant="quiet"
              label={used ? t('editor.panel.deleteUsed') : t('editor.panel.delete')}
              disabled={used > 0}
              onClick={() => removeFile(pack.id, file.path)}
            />
          </li>
        );
      })}
    </ul>
  );
}

/** The pack's shared author or source records, read only (D-114). */
function SharedList({ which }: { which: 'authors' | 'sources' }) {
  const { t } = useTranslation();
  const { document } = usePack();
  const records = sharedRecords(document)[which];
  return (
    <div className="flex flex-col gap-2 p-2">
      <p className="text-fg-muted text-xs">{t('editor.panel.sharedHint')}</p>
      {records.length === 0 ? (
        <p className="text-fg-muted text-sm">{t('editor.panel.empty')}</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {records.map((record) => (
            <li key={record.id} className="text-sm">
              <span className="font-mono text-fg-muted text-xs">@{record.id}</span>{' '}
              <span className="text-fg-secondary">{record.text}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** SIQuester's side panel (D-117, D-121): the pack's files by kind, and its shared records. */
export function SidePanel({ pack }: { pack: EditorPack }) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<Tab>('image');
  return (
    <aside className="flex w-72 shrink-0 flex-col border-line-subtle border-r bg-surface-2">
      <div role="tablist" className="flex flex-wrap gap-1 border-line-subtle border-b p-2">
        {TABS.map((each) => (
          <button
            key={each.tab}
            type="button"
            role="tab"
            aria-selected={tab === each.tab}
            className={cn(
              'cursor-pointer rounded-sm border-0 px-2 py-1 font-semibold text-xs',
              tab === each.tab
                ? 'bg-surface-3 text-fg'
                : 'bg-transparent text-fg-muted hover:text-fg',
            )}
            onClick={() => setTab(each.tab)}
          >
            {t(each.label)}
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {tab === 'authors' || tab === 'sources' ? (
          <SharedList which={tab} />
        ) : (
          <FileList pack={pack} kind={tab} />
        )}
      </div>
    </aside>
  );
}
