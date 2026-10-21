import { searchPack } from '@svoyak/siq/document';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { IconButton } from '@/components/core/IconButton';
import { type EditorPack, useEditor } from '@/state/editor';

/** SIQuester's search: matches across the pack, previous and next jumping to each (D-121). */
export function SearchBox({ pack }: { pack: EditorPack }) {
  const { t } = useTranslation();
  const revealItem = useEditor((state) => state.revealItem);
  const [query, setQuery] = useState('');
  const [current, setCurrent] = useState(0);
  const results = useMemo(
    () => searchPack(pack.history.present, query),
    [pack.history.present, query],
  );
  const go = (offset: number) => {
    if (results.length === 0) return;
    const next = (current + offset + results.length) % results.length;
    setCurrent(next);
    const path = results[next];
    if (path) revealItem(pack.id, path);
  };
  return (
    <div className="flex items-center gap-1">
      <input
        type="search"
        aria-label={t('editor.search.label')}
        placeholder={t('editor.search.label')}
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setCurrent(-1);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') go(event.shiftKey ? -1 : 1);
        }}
        className="h-8 w-56 rounded-sm border border-line bg-sunken px-2 text-fg text-sm outline-none focus:border-(--focus-ring)"
      />
      {query.trim() ? (
        <span className="w-16 text-center font-mono text-fg-muted text-xs tabular-nums">
          {results.length
            ? t('editor.search.position', {
                current: Math.max(current, 0) + 1,
                total: results.length,
              })
            : t('editor.search.nothing')}
        </span>
      ) : null}
      <IconButton
        icon="chevron-up"
        size="sm"
        variant="quiet"
        label={t('editor.search.previous')}
        disabled={!results.length}
        onClick={() => go(-1)}
      />
      <IconButton
        icon="chevron-down"
        size="sm"
        variant="quiet"
        label={t('editor.search.next')}
        disabled={!results.length}
        onClick={() => go(1)}
      />
    </div>
  );
}
