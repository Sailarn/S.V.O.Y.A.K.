/** How many things people said that have not been read yet — nothing when there are none. */
export function UnreadBadge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span className="flex h-4.5 min-w-4.5 items-center justify-center rounded-xs bg-accent px-1.5 font-mono text-2xs font-bold text-ink-1000">
      {count}
    </span>
  );
}
