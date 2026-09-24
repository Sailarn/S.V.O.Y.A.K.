/** The picked cell before its question (D-77): the theme and the price, as large as they go,
 *  until the host moves on to the question itself. */
export function CellAnnounce({ theme, price }: { theme: string; price: number }) {
  return (
    <div className="flex h-full min-h-0 w-full flex-col items-center justify-center gap-4 overflow-y-auto p-3 text-center">
      <span className="max-w-full break-words font-bold font-display text-far-lg tracking-display motion-safe:animate-[sv-show-in_var(--dur-reveal)_var(--ease-out)]">
        {theme}
      </span>
      <span className="font-bold font-mono text-far-2xl text-gold-400 tabular-nums leading-none motion-safe:animate-[sv-show-in_var(--dur-reveal)_var(--ease-out)]">
        {price}
      </span>
    </div>
  );
}
