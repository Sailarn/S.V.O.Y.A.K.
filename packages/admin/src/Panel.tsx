import type { ReactNode } from 'react';

/** One framed block of the control room, with its label in the corner. */
export function Panel({
  title,
  aside,
  children,
  delay = 0,
  className = '',
}: {
  title: string;
  aside?: ReactNode;
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  return (
    <section
      className={`rise rounded-xl border border-line bg-panel/80 p-4 backdrop-blur ${className}`}
      style={{ animationDelay: `${delay}ms` }}
    >
      <header className="mb-3 flex items-center justify-between gap-3">
        <h2 className="font-mono text-[11px] tracking-[0.25em] text-muted uppercase">{title}</h2>
        {aside}
      </header>
      {children}
    </section>
  );
}
