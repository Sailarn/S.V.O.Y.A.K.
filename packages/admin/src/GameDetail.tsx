import type { AdminGameDetail } from '@svoyak/protocol';
import { useEffect, useState } from 'react';
import { admin } from '@/api';
import { GameTimeline } from '@/GameTimeline';
import { placeLabel } from '@/place';

function ms(value: number): string {
  return `${value} ms`;
}

/** One game opened up (D-165): every screen as its log saw it, then what went wrong, in
 *  order. */
export function GameDetail({ roomId, onShut }: { roomId: string; onShut: () => void }) {
  const [detail, setDetail] = useState<AdminGameDetail | null>(null);

  useEffect(() => {
    const shutOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onShut();
    };
    window.addEventListener('keydown', shutOnEscape);
    return () => window.removeEventListener('keydown', shutOnEscape);
  }, [onShut]);

  useEffect(() => {
    admin
      .game(roomId)
      .then(setDetail)
      .catch(() => setDetail({ game: null, live: false, log: null, places: [] }));
  }, [roomId]);

  return (
    <div className="fixed inset-0 z-20 flex justify-end">
      <button
        type="button"
        aria-label="Close"
        className="absolute inset-0 cursor-default bg-black/50 backdrop-blur-sm"
        onClick={onShut}
      />
      <aside className="rise relative h-full w-full max-w-3xl overflow-y-auto border-l border-line bg-room p-6">
        <header className="mb-5 flex items-start justify-between">
          <div>
            <div className="font-mono text-[11px] tracking-[0.25em] text-muted uppercase">
              {detail?.live ? 'on the server' : 'from the history'}
            </div>
            <h2 className="font-display text-xl font-bold">{detail?.game?.name ?? '…'}</h2>
            <div className="text-sm text-muted">
              {detail?.game?.packName} · PIN <span className="text-amber">{detail?.game?.pin}</span>
            </div>
          </div>
          <button type="button" onClick={onShut} className="text-2xl text-muted hover:text-fg">
            ×
          </button>
        </header>
        {detail && detail.places.length > 0 ? (
          <p className="font-mono text-xs text-muted">
            From: {detail.places.map((place) => placeLabel(place)).join(' · ')}
          </p>
        ) : null}
        {detail && detail.log === null ? (
          <p className="text-sm text-muted">
            No diagnostics log for this game — it went with its room.
          </p>
        ) : null}
        {detail?.log ? (
          <>
            <h3 className="mb-2 font-mono text-[11px] tracking-[0.25em] text-muted uppercase">
              Screens
            </h3>
            <div className="mb-6 overflow-x-auto">
              <table className="w-full text-left font-mono text-xs">
                <thead className="text-muted">
                  <tr>
                    {[
                      'Who',
                      'Device',
                      'Joins',
                      'Drops',
                      'Offline',
                      'Round trip',
                      'Media',
                      'Failed',
                      'Slowest',
                      'Stalls',
                    ].map((heading) => (
                      <th key={heading} className="py-2 pr-3 font-normal whitespace-nowrap">
                        {heading}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {detail.log.screens.map((screen) => (
                    <tr key={`${screen.role}:${screen.name}`} className="border-t border-line">
                      <td className="py-2 pr-3 whitespace-nowrap">
                        {screen.name}
                        <span className="text-muted">
                          {' '}
                          · {screen.seat === null ? screen.role : `seat ${screen.seat}`}
                        </span>
                      </td>
                      <td className="py-2 pr-3 whitespace-nowrap text-muted">{screen.device}</td>
                      <td className="py-2 pr-3">{screen.joins}</td>
                      <td className={`py-2 pr-3 ${screen.drops > 0 ? 'text-onair' : ''}`}>
                        {screen.drops}
                      </td>
                      <td className="py-2 pr-3">{Math.round(screen.longestOfflineMs / 1000)} s</td>
                      <td className="py-2 pr-3 whitespace-nowrap">
                        {screen.roundTrip
                          ? `${screen.roundTrip.averageMs} / ${ms(screen.roundTrip.maxMs)}`
                          : '—'}
                      </td>
                      <td className="py-2 pr-3 whitespace-nowrap">
                        {screen.media.files} · {screen.media.megabytes} MB
                      </td>
                      <td className={`py-2 pr-3 ${screen.media.failed > 0 ? 'text-onair' : ''}`}>
                        {screen.media.failed + screen.media.unfinished}
                      </td>
                      <td className="py-2 pr-3">{ms(screen.slowestMediaMs)}</td>
                      <td className="py-2 pr-3">{screen.stalls}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <h3 className="mb-2 font-mono text-[11px] tracking-[0.25em] text-muted uppercase">
              What went wrong · {detail.log.problems.length}
            </h3>
            {detail.log.problems.length === 0 ? (
              <p className="text-sm text-good">Nothing the log saw.</p>
            ) : (
              <ol className="flex flex-col gap-1 font-mono text-xs">
                {detail.log.problems.map((problem, index) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: the timeline is in order and never reorders
                  <li key={index} className="flex gap-3 border-t border-line py-1.5">
                    <span className="shrink-0 text-muted">{problem.at.slice(11, 19)}</span>
                    <span className="shrink-0 text-amber">{problem.who}</span>
                    <span>{problem.what}</span>
                  </li>
                ))}
              </ol>
            )}
            <GameTimeline roomId={roomId} />
          </>
        ) : null}
      </aside>
    </div>
  );
}
