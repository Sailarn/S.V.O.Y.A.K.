/** The picked cell before its question (D-77): the theme and the price, as large as they go,
 *  and the author's note on the theme when there is one, until the host moves on to the
 *  question itself. */
export function CellAnnounce({
  theme,
  comment,
  price,
}: {
  theme: string;
  comment?: string;
  price: number;
}) {
  return (
    <div className="flex h-full min-h-0 w-full flex-col items-center justify-center gap-4 overflow-y-auto p-3 text-center">
      <span className="max-w-full break-words font-bold font-display text-far-lg tracking-display motion-safe:animate-[sv-show-in_var(--dur-reveal)_var(--ease-out)]">
        {theme}
      </span>
      {comment ? (
        <p className="max-w-xl whitespace-pre-line text-fg-secondary text-sm">{comment}</p>
      ) : null}
      <span className="font-bold font-mono text-far-2xl text-gold-400 tabular-nums leading-none motion-safe:animate-[sv-show-in_var(--dur-reveal)_var(--ease-out)]">
        {price}
      </span>
    </div>
  );
}
