import type { ReactNode } from 'react';

/** One block of the side panel, stacked above the chat. */
export function PanelTier({ children }: { children: ReactNode }) {
  return (
    <section className="flex shrink-0 flex-col gap-2 rounded-md border border-line-subtle bg-surface-1 px-3 py-2">
      {children}
    </section>
  );
}
