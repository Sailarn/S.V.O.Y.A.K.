import type { SigameStats } from '@svoyak/protocol';
import { Bar, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AXIS, COLOR, Frame, grid, TOOLTIP } from '@/chartTheme';
import { ago } from '@/format';
import { Panel } from '@/Panel';
import { TallyBars } from '@/TallyBars';

const DAY_LABEL_FROM = 5;

/** SIGame beside us (D-171): its games a day from its public statistics, ours on the same
 *  days, how long its games last, and the packs it plays most this week. */
export function Sigame({ stats }: { stats: SigameStats | null }) {
  const days = stats?.days ?? [];
  const latest = days.at(-1);
  const total = days.reduce((sum, day) => sum + day.games, 0);
  const ours = days.reduce((sum, day) => sum + day.ours, 0);
  const points = days.map((day) => ({ ...day, label: day.day.slice(DAY_LABEL_FROM) }));
  return (
    <Panel
      title="SIGame beside us · 14 days"
      delay={420}
      hint="SIGame's own public numbers over the last 14 days — games a day and its average game — beside ours, fetched from its server now and then."
      aside={
        stats?.fetchedAt ? (
          <span className="font-mono text-[11px] text-muted">fetched {ago(stats.fetchedAt)}</span>
        ) : null
      }
    >
      {days.length === 0 ? (
        <p className="text-sm text-muted">Fetching SIGame's statistics…</p>
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <Frame>
              <ResponsiveContainer>
                <ComposedChart data={points}>
                  {grid()}
                  <XAxis dataKey="label" {...AXIS} minTickGap={16} />
                  <YAxis yAxisId="sigame" {...AXIS} width={44} />
                  <YAxis
                    yAxisId="ours"
                    orientation="right"
                    {...AXIS}
                    width={32}
                    allowDecimals={false}
                  />
                  <Tooltip {...TOOLTIP} />
                  <Bar
                    yAxisId="sigame"
                    dataKey="games"
                    name="SIGame games"
                    fill={COLOR.violet}
                    radius={[3, 3, 0, 0]}
                  />
                  <Line
                    yAxisId="ours"
                    dataKey="ours"
                    name="our games"
                    stroke={COLOR.amber}
                    dot
                    type="monotone"
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </Frame>
            <dl className="mt-3 grid grid-cols-3 gap-3 font-mono text-xs">
              <div>
                <dt className="text-muted">SIGame, 14 days</dt>
                <dd className="text-lg">{total.toLocaleString('en')}</dd>
              </div>
              <div>
                <dt className="text-muted">Its average game</dt>
                <dd className="text-lg">{latest?.averageMinutes ?? '—'} min</dd>
              </div>
              <div>
                <dt className="text-muted">Ours, 14 days</dt>
                <dd className="text-lg text-amber">
                  {ours} · {total > 0 ? ((ours / total) * 100).toFixed(3) : '0'}%
                </dd>
              </div>
            </dl>
          </div>
          <section>
            <h3 className="mb-2 font-mono text-[11px] tracking-[0.2em] text-muted uppercase">
              Its packs played most · 7 days
            </h3>
            <TallyBars rows={stats?.packs ?? []} tone="bg-violet" />
          </section>
        </div>
      )}
    </Panel>
  );
}
