import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { useLayout } from '@/lib/useLayout';

/** The room: navy ground plus one broad glow from above, so the light comes from where
 *  the question appears. Desktop and phone are two arrangements of the same screen,
 *  selected by the class on this root — never by a media query (handoff §4). `overflow-clip`,
 *  not `hidden`: a hidden overflow can still be scrolled by the browser bringing a focused
 *  field into view, which shifts the whole screen with no way to scroll it back. */
export function Screen({ children, className }: { children: ReactNode; className?: string }) {
  const layout = useLayout();
  return (
    <div
      className={cn(
        'sv',
        layout === 'p' ? 'sv--p' : 'sv--d',
        'relative flex h-full min-h-0 flex-col overflow-clip bg-room bg-(image:--bg-glow) text-fg',
        // Clear of a phone's notch and home bar, in landscape too; nothing on a desk. The top
        // is the bar's own to keep clear (`ScreenBar`), its colour reaching under the status bar.
        'pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)]',
        className,
      )}
    >
      {children}
    </div>
  );
}

/** The 46px bar every screen wears (52px on a phone). */
/** The bar along a screen's top. `tight` packs its controls closer, for a bar that carries
 *  more of them (the game's). */
export function ScreenBar({ children, tight = false }: { children: ReactNode; tight?: boolean }) {
  return (
    <div
      className={cn(
        'flex shrink-0 items-center gap-2 overflow-hidden border-b border-line-subtle bg-[color-mix(in_oklab,var(--bg-sunken)_60%,transparent)] px-3 desk:h-[46px] phone:h-13 phone:gap-1 phone:px-2',
        // Up under a phone's status bar — the screen's own top inset — its controls still below it.
        'box-content -mt-[env(safe-area-inset-top)] pt-[env(safe-area-inset-top)]',
        tight && 'gap-1 phone:gap-0.5',
      )}
    >
      {children}
    </div>
  );
}

export function BarSpacer() {
  return <span className="min-w-0 flex-1" />;
}

export function Wordmark({ children }: { children: ReactNode }) {
  return (
    <span className="shrink-0 font-display text-sm font-extrabold tracking-[0.02em] whitespace-nowrap text-gold-400 phone:text-xs">
      {children}
    </span>
  );
}
