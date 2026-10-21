import type { HistoryRange, Sample } from '@svoyak/protocol';
import {
  Area,
  Bar,
  BarChart,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  YAxis,
} from 'recharts';
import { AXIS, COLOR, FILL_OPACITY, Frame, grid, TOOLTIP, timeAxis } from '@/chartTheme';
import { tick } from '@/format';
import { Panel } from '@/Panel';

const MB = 1024 * 1024;
const PEOPLE_STACK = 'people';

/** The history, charted (D-165): who was on, what went out, how hard the server worked. */
export function Charts({ samples, range }: { samples: Sample[]; range: HistoryRange }) {
  const wide = range === 'week' || range === 'month';
  const points = samples.map((sample) => ({
    ...sample,
    label: tick(sample.at, wide),
    outMb: Math.round(((sample.bytesOut ?? 0) / MB) * 10) / 10,
    inMb: Math.round(((sample.bytesIn ?? 0) / MB) * 10) / 10,
  }));

  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <Panel title="People in games" delay={60} className="lg:col-span-2">
        <Frame>
          <ResponsiveContainer>
            <ComposedChart data={points}>
              {grid()}
              {timeAxis()}
              <YAxis {...AXIS} width={32} allowDecimals={false} />
              <Tooltip {...TOOLTIP} />
              {[
                { key: 'players', color: COLOR.cyan },
                { key: 'hosts', color: COLOR.amber },
                { key: 'watchers', color: COLOR.violet },
              ].map(({ key, color }) => (
                <Area
                  key={key}
                  dataKey={key}
                  name={key}
                  stackId={PEOPLE_STACK}
                  stroke={color}
                  fill={color}
                  fillOpacity={FILL_OPACITY}
                  type="stepAfter"
                />
              ))}
              <Line
                dataKey="connections"
                name="all screens"
                stroke={COLOR.muted}
                strokeDasharray="3 3"
                dot={false}
                type="monotone"
              />
            </ComposedChart>
          </ResponsiveContainer>
        </Frame>
      </Panel>
      <Panel title="Games" delay={90}>
        <Frame>
          <ResponsiveContainer>
            <ComposedChart data={points}>
              {grid()}
              {timeAxis()}
              <YAxis {...AXIS} width={32} allowDecimals={false} />
              <Tooltip {...TOOLTIP} />
              <Area
                dataKey="occupied"
                name="with people"
                stroke={COLOR.onair}
                fill={COLOR.onair}
                fillOpacity={FILL_OPACITY}
                type="stepAfter"
              />
              <Line
                dataKey="playing"
                name="games on"
                stroke={COLOR.amber}
                dot={false}
                type="stepAfter"
              />
            </ComposedChart>
          </ResponsiveContainer>
        </Frame>
      </Panel>
      <Panel title="Traffic, MB" delay={120}>
        <Frame>
          <ResponsiveContainer>
            <BarChart data={points}>
              {grid()}
              {timeAxis()}
              <YAxis {...AXIS} width={40} />
              <Tooltip {...TOOLTIP} cursor={{ fill: COLOR.line, fillOpacity: 0.3 }} />
              <Bar dataKey="outMb" name="MB out" fill={COLOR.amber} radius={[3, 3, 0, 0]} />
              <Bar dataKey="inMb" name="MB in" fill={COLOR.cyan} radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </Frame>
      </Panel>
      <Panel title="CPU % · memory MB" delay={180}>
        <Frame>
          <ResponsiveContainer>
            <ComposedChart data={points}>
              {grid()}
              {timeAxis()}
              <YAxis {...AXIS} width={40} />
              <Tooltip {...TOOLTIP} />
              <Area
                dataKey="serverMb"
                name="memory MB"
                stroke={COLOR.violet}
                fill={COLOR.violet}
                fillOpacity={FILL_OPACITY}
                type="monotone"
              />
              <Line
                dataKey="cpuPercent"
                name="CPU %"
                stroke={COLOR.good}
                dot={false}
                type="monotone"
              />
            </ComposedChart>
          </ResponsiveContainer>
        </Frame>
      </Panel>
      <Panel title="Server delay, ms" delay={240}>
        <Frame>
          <ResponsiveContainer>
            <ComposedChart data={points}>
              {grid()}
              {timeAxis()}
              <YAxis {...AXIS} width={40} />
              <Tooltip {...TOOLTIP} />
              <Area
                dataKey="waitMaxMs"
                name="worst"
                stroke={COLOR.onair}
                fill={COLOR.onair}
                fillOpacity={FILL_OPACITY}
                type="monotone"
              />
              <Line
                dataKey="waitP99Ms"
                name="99% under"
                stroke={COLOR.warn}
                dot={false}
                type="monotone"
              />
            </ComposedChart>
          </ResponsiveContainer>
        </Frame>
      </Panel>
    </div>
  );
}
