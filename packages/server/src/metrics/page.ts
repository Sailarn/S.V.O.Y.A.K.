import type { Snapshot } from './snapshot.ts';

/** The free traffic out a month on the Azure account (D-164). */
const FREE_MONTHLY_GB = 100;
const BYTES_PER_GB = 1024 ** 3;
const SECONDS_PER_HOUR = 3600;
/** The page reloads itself, so it can be left open on a game night. */
const REFRESH_SECONDS = 30;

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function gigabytes(bytes: number): string {
  return (bytes / BYTES_PER_GB).toFixed(2);
}

function hours(seconds: number): string {
  return (seconds / SECONDS_PER_HOUR).toFixed(1);
}

function row(label: string, value: string): string {
  return `<tr><th>${escapeHtml(label)}</th><td>${escapeHtml(value)}</td></tr>`;
}

function trafficLine(bytes: number | null): string {
  if (bytes === null) return 'unknown here (Linux only)';
  const share = Math.round((bytes / BYTES_PER_GB / FREE_MONTHLY_GB) * 100);
  return `${gigabytes(bytes)} GB of ${FREE_MONTHLY_GB} GB free (${share}%)`;
}

function nowTable(stats: Snapshot): string {
  const { rooms, memory, disk } = stats;
  return [
    row(
      'Rooms',
      `${rooms.total} kept · ${rooms.occupied} with people in · ${rooms.playing} games on`,
    ),
    row('Connections', String(stats.connections)),
    row('Traffic out this month', trafficLine(stats.monthBytesOut)),
    row('Server memory', `${memory.serverMb} MB`),
    row('Machine memory', `${memory.freeMb} MB free of ${memory.totalMb} MB`),
    row(
      'Disk',
      disk
        ? `${(disk.freeMb / 1024).toFixed(1)} GB free of ${(disk.totalMb / 1024).toFixed(1)} GB`
        : 'unknown',
    ),
    row(
      'Server kept messages waiting',
      `typically ${stats.waiting.p50Ms} ms · 99% under ${stats.waiting.p99Ms} ms · worst ${stats.waiting.maxMs} ms`,
    ),
    row('Load (1, 5, 15 min)', stats.load.join(' · ')),
    row('Server up', `${hours((stats.at - stats.serverStartedAt) / 1000)} h`),
    row('Machine up', `${hours(stats.machineUpSeconds)} h`),
    row('Errors since start', String(stats.errors.total)),
  ].join('');
}

function daysTable(stats: Snapshot): string {
  const header =
    '<tr><th>Day (UTC)</th><th>Rooms opened</th><th>Packs</th><th>Refused</th><th>Peak connections</th><th>Peak rooms</th><th>Out, GB</th></tr>';
  const lines = stats.days.map(
    ({ day, counts }) =>
      `<tr><td>${day}</td><td>${counts.roomsOpened}</td><td>${counts.packsUploaded}</td><td>${counts.refused}</td><td>${counts.peakConnections}</td><td>${counts.peakRooms}</td><td>${gigabytes(counts.bytesOut)}</td></tr>`,
  );
  return header + lines.join('');
}

function gamesTable(stats: Snapshot, key: string): string {
  if (stats.games.length === 0) return '<p>None.</p>';
  const header =
    '<tr><th>PIN</th><th>Name</th><th>Pack</th><th>Phase</th><th>Round</th><th>Screens</th><th>State, KB</th><th>Updates</th><th>Updates, MB</th><th>Pack media, MB</th></tr>';
  const lines = stats.games.map(
    (game) =>
      `<tr><td><a href="/stats/game/${game.roomId}?key=${encodeURIComponent(key)}">${escapeHtml(game.pin)}</a></td><td>${escapeHtml(game.name)}</td><td>${escapeHtml(game.packName)}</td><td>${game.phase}</td><td>${game.round ?? '—'}</td><td>${game.screens}</td><td>${game.stateKb}</td><td>${game.updatesSent}</td><td>${game.updatesMb}</td><td>${game.packMediaMb}</td></tr>`,
  );
  return `<div class="wrap"><table>${header}${lines.join('')}</table></div>`;
}

function errorsList(stats: Snapshot): string {
  if (stats.errors.latest.length === 0) return '<p>None.</p>';
  const items = stats.errors.latest.map(
    ({ at, message }) =>
      `<li><time>${new Date(at).toISOString()}</time><pre>${escapeHtml(message)}</pre></li>`,
  );
  return `<ol>${items.join('')}</ol>`;
}

/** The private stats page (D-164): plain HTML from the server, readable on a phone, for the
 *  server's owner only. */
export function statsPage(stats: Snapshot, key: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<meta http-equiv="refresh" content="${REFRESH_SECONDS}">
<title>S.V.O.Y.A.K stats</title>
<style>
  body { margin: 0; padding: 16px; background: #10131a; color: #e8ebf2; font: 14px/1.4 system-ui, sans-serif; }
  h1 { font-size: 18px; } h2 { font-size: 15px; margin-top: 24px; }
  .wrap { overflow-x: auto; }
  table { border-collapse: collapse; }
  th, td { text-align: left; padding: 4px 12px 4px 0; border-bottom: 1px solid #262b38; white-space: nowrap; }
  th { color: #9aa3b5; font-weight: 500; }
  pre { white-space: pre-wrap; word-break: break-word; color: #f2a7b1; margin: 4px 0 12px; }
  time { color: #9aa3b5; }
  a { color: #ffc23d; }
</style>
</head>
<body>
<h1>S.V.O.Y.A.K — ${new Date(stats.at).toISOString().replace('T', ' ').slice(0, 19)} UTC</h1>
<div class="wrap"><table>${nowTable(stats)}</table></div>
<h2>Games (since the server started)</h2>
${gamesTable(stats, key)}
<h2>By day</h2>
<div class="wrap"><table>${daysTable(stats)}</table></div>
<h2>Latest errors</h2>
${errorsList(stats)}
</body>
</html>`;
}
