import type { HistoryRange } from '@svoyak/protocol';
import { useCallback, useState } from 'react';
import { admin } from '@/api';
import { Budget } from '@/Budget';
import { Charts } from '@/Charts';
import { Control } from '@/Control';
import { Exports } from '@/Exports';
import { span } from '@/format';
import { GameDetail } from '@/GameDetail';
import { Insights } from '@/Insights';
import { LiveConnections } from '@/LiveConnections';
import { LiveGames } from '@/LiveGames';
import { Months } from '@/Months';
import { Panel } from '@/Panel';
import { PlayedGames } from '@/PlayedGames';
import { RangePicker } from '@/RangePicker';
import { Sigame } from '@/Sigame';
import { Tiles } from '@/Tiles';
import { usePoll } from '@/usePoll';

const LIVE_MS = 5_000;
const GAMES_MS = 10_000;
const HISTORY_MS = 60_000;

/** The control room (D-165): the server now, its history, and every game. Live: the numbers
 *  refresh every few seconds while the page is open. */
export function Dashboard({ onSignedOut }: { onSignedOut: () => void }) {
  const [range, setRange] = useState<HistoryRange>('day');
  const [opened, setOpened] = useState<string | null>(null);

  const overview = usePoll(admin.overview, LIVE_MS, onSignedOut);
  const games = usePoll(admin.games, GAMES_MS, onSignedOut);
  const loadHistory = useCallback(() => admin.history(range), [range]);
  const history = usePoll(loadHistory, HISTORY_MS, onSignedOut);
  const loadSummary = useCallback(() => admin.summary(range), [range]);
  const summary = usePoll(loadSummary, HISTORY_MS, onSignedOut);
  const months = usePoll(admin.months, HISTORY_MS, onSignedOut);
  const sigame = usePoll(admin.sigame, HISTORY_MS, onSignedOut);

  const close = (roomId: string) => void admin.close(roomId).then(games.reload);
  const closeEmpty = () => void admin.closeEmpty().then(games.reload);
  const stats = overview.value;

  return (
    <div className="mx-auto flex max-w-[1600px] flex-col gap-3 px-4 py-5">
      <header className="rise flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span
            className={`h-2.5 w-2.5 rounded-full ${overview.failed ? 'bg-warn' : 'tally bg-onair'}`}
          />
          <h1 className="font-display text-lg font-bold text-amber">S.V.O.Y.A.K.</h1>
          <span className="font-mono text-[11px] tracking-[0.3em] text-muted">CONTROL ROOM</span>
        </div>
        <div className="flex items-center gap-4 font-mono text-xs text-muted">
          {overview.failed ? <span className="text-warn">server not answering</span> : null}
          {stats?.release ? <span>{stats.release}</span> : null}
          {stats ? <span>up {span(stats.at - stats.serverStartedAt)}</span> : null}
          <button
            type="button"
            onClick={() => void admin.logout().finally(onSignedOut)}
            className="rounded-md border border-line px-2.5 py-1 uppercase hover:text-fg"
          >
            Sign out
          </button>
        </div>
      </header>

      {stats ? (
        <Control
          state={stats.service}
          brakeGb={stats.budget.brakeGb}
          onMode={(mode) => void admin.setMode(mode).then(overview.reload)}
          onBrake={(gb) => void admin.setBrake(gb).then(overview.reload)}
        />
      ) : null}

      {stats ? <Tiles stats={stats} /> : null}

      <div className="flex items-center justify-between">
        <span className="font-mono text-[11px] tracking-[0.25em] text-muted uppercase">
          History
        </span>
        <div className="flex items-center gap-3">
          <Exports range={range} />
          <RangePicker range={range} onPick={setRange} />
        </div>
      </div>
      <Charts samples={history.value?.samples ?? []} range={range} />
      <Insights range={range} summary={summary.value} devicesNow={stats?.devices ?? null} />

      {games.value ? (
        <>
          <LiveGames
            games={games.value.live}
            onOpen={setOpened}
            onClose={close}
            onCloseEmpty={closeEmpty}
          />
          <PlayedGames games={games.value.played} onOpen={setOpened} />
        </>
      ) : null}

      {stats ? (
        <LiveConnections
          connections={stats.live}
          gameNames={new Map(stats.games.map((game) => [game.roomId, game.name]))}
          onOpen={setOpened}
        />
      ) : null}

      {stats ? (
        <Budget budget={stats.budget} limits={stats.limits} dataUse={stats.dataUse} />
      ) : null}

      {months.value ? <Months months={months.value} /> : null}

      <Sigame stats={sigame.value} />

      <footer className="pb-2 text-center font-mono text-[10px] text-muted">
        IP geolocation by{' '}
        <a href="https://db-ip.com" className="underline">
          DB-IP
        </a>{' '}
        (CC BY 4.0)
      </footer>

      {stats && stats.errors.latest.length > 0 ? (
        <Panel title={`Errors · ${stats.errors.total}`} delay={420}>
          <ol className="flex flex-col gap-2 font-mono text-xs">
            {stats.errors.latest.map((error) => (
              <li
                key={`${error.at}:${error.message.slice(0, 40)}`}
                className="border-t border-line pt-2"
              >
                <div className="text-muted">{new Date(error.at).toISOString()}</div>
                <pre className="whitespace-pre-wrap break-words text-onair">{error.message}</pre>
              </li>
            ))}
          </ol>
        </Panel>
      ) : null}

      {opened ? <GameDetail roomId={opened} onShut={() => setOpened(null)} /> : null}
    </div>
  );
}
