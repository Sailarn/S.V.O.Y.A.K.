import type { ReactNode } from 'react';

/** One framed block of the control room, with its label in the corner. */
export function Panel({
  title,
  hint,
  aside,
  children,
  delay = 0,
  className = '',
}: {
  title: string;
  /** What the block shows and how it is counted, on hovering its label. */
  hint?: string;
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
        <h2
          title={hint}
          className={`font-mono text-[11px] tracking-[0.25em] text-muted uppercase ${hint ? 'cursor-help' : ''}`}
        >
          {title}
          {hint ? <span className="ml-1.5 tracking-normal opacity-60">ⓘ</span> : null}
        </h2>
        {aside}
      </header>
      {children}
    </section>
  );
}
