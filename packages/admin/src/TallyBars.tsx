/** A short ranked list as bars, each the share of the largest. */
export function TallyBars({
  rows,
  tone,
}: {
  rows: Array<{ name: string; count: number; note?: string }>;
  tone: string;
}) {
  if (rows.length === 0) return <p className="text-xs text-muted">Nothing yet.</p>;
  const largest = Math.max(...rows.map((row) => row.count));
  return (
    <ol className="flex flex-col gap-1.5">
      {rows.map((row) => (
        <li key={row.name} className="flex flex-col gap-0.5">
          <div className="flex justify-between gap-2 font-mono text-xs">
            <span className="truncate">{row.name}</span>
            <span className="shrink-0 text-muted">
              {row.count}
              {row.note ? ` · ${row.note}` : ''}
            </span>
          </div>
          <div className="h-1 overflow-hidden rounded-full bg-line">
            <div
              className={`h-full ${tone}`}
              style={{ width: `${(row.count / largest) * 100}%` }}
            />
          </div>
        </li>
      ))}
    </ol>
  );
}
