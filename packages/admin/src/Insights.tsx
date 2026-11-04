import type { Devices, HistoryRange, PeriodSummary, Tally } from '@svoyak/protocol';
import { Panel } from '@/Panel';
import { namedCountries } from '@/place';
import { TallyBars } from '@/TallyBars';

const NONE = '—';

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="font-mono text-[11px] tracking-[0.2em] text-muted uppercase">{label}</dt>
      <dd className="font-mono text-2xl font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

function share(part: number, whole: number): string {
  return whole === 0 ? NONE : `${Math.round((part / whole) * 100)}%`;
}

function GameFigures({ summary }: { summary: PeriodSummary }) {
  return (
    <dl className="grid grid-cols-2 gap-4">
      <Figure label="Rooms opened" value={String(summary.opened)} />
      <Figure label="Games started" value={String(summary.started)} />
      <Figure label="Finished" value={String(summary.finished)} />
      <Figure label="Finish rate" value={share(summary.finished, summary.started)} />
      <Figure
        label="Average game"
        value={summary.averageMinutes === null ? NONE : `${summary.averageMinutes} min`}
      />
      <Figure label="Players a game" value={String(summary.averagePlayers ?? NONE)} />
    </dl>
  );
}

function Heading({ children }: { children: string }) {
  return (
    <h3 className="mb-2 font-mono text-[11px] tracking-[0.2em] text-muted uppercase">{children}</h3>
  );
}

/** "iPhone 5 · Windows 2" — who is on now, in one line. */
function nowLine(tallies: Tally[]): string {
  return tallies.map((tally) => `${tally.name} ${tally.count}`).join(' · ') || 'nobody';
}

/** How the chosen span went (D-165): the games, the packs chosen, the devices people came
 *  from — what SIGame's own statistics count, from the history. */
export function Insights({
  range,
  summary,
  devicesNow,
}: {
  range: HistoryRange;
  summary: PeriodSummary | null;
  devicesNow: Devices | null;
}) {
  return (
    <Panel
      title={`The last ${range}`}
      delay={270}
      hint="Over the chosen span: rooms opened, games started and finished (finish rate = finished ÷ started), the average game's length and players, how games ended, the packs played most, and the devices and places people came from."
    >
      {summary ? (
        <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-4">
          <section>
            <Heading>Games</Heading>
            <GameFigures summary={summary} />
          </section>
          <section>
            <Heading>Packs played most</Heading>
            <TallyBars
              rows={summary.packs.map((pack) => ({
                name: pack.name,
                count: pack.games,
                note: `${pack.finished} finished`,
              }))}
              tone="bg-amber"
            />
          </section>
          <section className="flex flex-col gap-4">
            <div>
              <Heading>Systems · connections</Heading>
              <TallyBars rows={summary.devices.systems} tone="bg-cyan" />
            </div>
            <div>
              <Heading>Browsers · connections</Heading>
              <TallyBars rows={summary.devices.browsers} tone="bg-violet" />
            </div>
            {devicesNow ? (
              <p className="font-mono text-xs text-muted">Now: {nowLine(devicesNow.systems)}</p>
            ) : null}
          </section>
          <section className="flex flex-col gap-4">
            <div>
              <Heading>Countries · connections</Heading>
              <TallyBars rows={namedCountries(summary.places.countries)} tone="bg-good" />
            </div>
            <div>
              <Heading>Cities · connections</Heading>
              <TallyBars rows={summary.places.cities} tone="bg-warn" />
            </div>
          </section>
        </div>
      ) : (
        <p className="text-sm text-muted">Loading…</p>
      )}
    </Panel>
  );
}
