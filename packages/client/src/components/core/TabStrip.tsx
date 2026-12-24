import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';

/** A row of tabs, one chosen: each a translation key's words, and a badge if it has one. */
export function TabStrip<Tab extends string>({
  tabs,
  tab,
  onTab,
  className,
}: {
  tabs: readonly { tab: Tab; label: string; badge?: ReactNode }[];
  tab: Tab;
  onTab: (tab: Tab) => void;
  className?: string;
}) {
  const { t } = useTranslation();
  return (
    <div
      role="tablist"
      className={cn('flex flex-wrap gap-1 border-line-subtle border-b pb-2', className)}
    >
      {tabs.map((each) => (
        <button
          key={each.tab}
          type="button"
          role="tab"
          aria-selected={tab === each.tab}
          className={cn(
            'flex cursor-pointer items-center gap-1.5 rounded-sm border-0 px-3 py-1.5 font-semibold text-sm',
            tab === each.tab
              ? 'bg-surface-3 text-fg'
              : 'bg-transparent text-fg-muted hover:text-fg',
          )}
          onClick={() => onTab(each.tab)}
        >
          {t(each.label)}
          {each.badge}
        </button>
      ))}
    </div>
  );
}
