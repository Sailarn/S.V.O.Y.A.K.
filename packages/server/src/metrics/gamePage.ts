import type { GameSummary } from '../diagnostics/summary.ts';

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function cells(values: Array<string | number>): string {
  return values.map((value) => `<td>${escapeHtml(String(value))}</td>`).join('');
}

function screensTable(summary: GameSummary): string {
  const header =
    '<tr><th>Who</th><th>Role</th><th>Device</th><th>Joins</th><th>Drops</th><th>Longest offline</th><th>Round trip min / avg / max</th><th>Media files</th><th>MB</th><th>Unfinished</th><th>Failed</th><th>Slowest ready</th><th>Stalls</th></tr>';
  const rows = summary.screens.map((screen) => {
    const trip = screen.roundTrip
      ? `${screen.roundTrip.minMs} / ${screen.roundTrip.averageMs} / ${screen.roundTrip.maxMs} ms`
      : '—';
    return `<tr>${cells([
      screen.seat === null ? screen.name : `${screen.name} (seat ${screen.seat})`,
      screen.role,
      screen.device,
      screen.joins,
      screen.drops,
      `${Math.round(screen.longestOfflineMs / 1000)} s`,
      trip,
      screen.media.files,
      screen.media.megabytes,
      screen.media.unfinished,
      screen.media.failed,
      `${screen.slowestMediaMs} ms`,
      screen.stalls,
    ])}</tr>`;
  });
  return `<div class="wrap"><table>${header}${rows.join('')}</table></div>`;
}

function problemsList(summary: GameSummary): string {
  if (summary.problems.length === 0) return '<p>Nothing went wrong that the log saw.</p>';
  const rows = summary.problems.map(
    (problem) =>
      `<tr>${cells([problem.at.replace('T', ' ').slice(0, 19), problem.who, problem.what])}</tr>`,
  );
  return `<div class="wrap"><table><tr><th>When (UTC)</th><th>Who</th><th>What</th></tr>${rows.join('')}</table></div>`;
}

/** One game's diagnostics, readable (D-164): its screens, then what went wrong, in order. */
export function gamePage(title: string, summary: GameSummary | null): string {
  const body =
    summary === null
      ? '<p>No diagnostics log for this game — the server writes one only with SVOYAK_DIAGNOSTICS=1.</p>'
      : `<p>${summary.lines} lines in the log.</p><h2>Screens</h2>${screensTable(summary)}<h2>What went wrong</h2>${problemsList(summary)}`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${escapeHtml(title)}</title>
<style>
  body { margin: 0; padding: 16px; background: #10131a; color: #e8ebf2; font: 14px/1.4 system-ui, sans-serif; }
  h1 { font-size: 18px; } h2 { font-size: 15px; margin-top: 24px; }
  .wrap { overflow-x: auto; }
  table { border-collapse: collapse; }
  th, td { text-align: left; padding: 4px 12px 4px 0; border-bottom: 1px solid #262b38; white-space: nowrap; }
  th { color: #9aa3b5; font-weight: 500; }
  a { color: #ffc23d; }
</style>
</head>
<body>
<h1>${escapeHtml(title)}</h1>
${body}
</body>
</html>`;
}
