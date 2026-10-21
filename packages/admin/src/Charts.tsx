import type { HistoryRange, Sample } from '@svoyak/protocol';
import type { ReactNode } from 'react';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { tick } from '@/format';
import { Panel } from '@/Panel';

const RANGES: HistoryRange[] = ['hour', 'day', 'week', 'month'];
const MB = 1024 * 1024;
const AXIS = { stroke: '#8f99b3', fontSize: 11, fontFamily: 'JetBrains Mono Variable' };
const TOOLTIP = {
  contentStyle: { background: '#141b31', border: '1px solid #263055', borderRadius: 8 },
  labelStyle: { color: '#8f99b3' },
};

function Frame({ children }: { children: ReactNode }) {
  return <div className="h-44">{children}</div>;
}

export function RangePicker({
  range,
  onPick,
}: {
  range: HistoryRange;
  onPick: (range: HistoryRange) => void;
}) {
  return (
    <div className="flex gap-1 rounded-lg border border-line p-0.5">
      {RANGES.map((each) => (
        <button
          key={each}
          type="button"
          onClick={() => onPick(each)}
          className={`rounded-md px-2.5 py-1 font-mono text-[11px] uppercase ${
            each === range ? 'bg-amber text-room' : 'text-muted hover:text-fg'
          }`}
        >
          {each}
        </button>
      ))}
    </div>
  );
}

/** The history, charted (D-165): who was on, what went out, how hard the server worked. */
export function Charts({ samples, range }: { samples: Sample[]; range: HistoryRange }) {
  const wide = range === 'week' || range === 'month';
  const points = samples.map((sample) => ({
    ...sample,
    label: tick(sample.at, wide),
    outMb: Math.round(((sample.bytesOut ?? 0) / MB) * 10) / 10,
  }));
  const xAxis = <XAxis dataKey="label" {...AXIS} minTickGap={24} />;
  const grid = <CartesianGrid stroke="#263055" strokeDasharray="2 4" vertical={false} />;

  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <Panel title="Screens & games" delay={60}>
        <Frame>
          <ResponsiveContainer>
            <ComposedChart data={points}>
              {grid}
              {xAxis}
              <YAxis {...AXIS} width={32} allowDecimals={false} />
              <Tooltip {...TOOLTIP} />
              <Area
                dataKey="connections"
                name="screens"
                stroke="#4cc9f0"
                fill="#4cc9f033"
                type="monotone"
              />
              <Line
                dataKey="playing"
                name="games on"
                stroke="#ffc23d"
                dot={false}
                type="stepAfter"
              />
              <Area
                dataKey="occupied"
                name="with people"
                stroke="#ff4d5e"
                fill="#ff4d5e22"
                type="stepAfter"
              />
            </ComposedChart>
          </ResponsiveContainer>
        </Frame>
      </Panel>
      <Panel title="Traffic out, MB" delay={120}>
        <Frame>
          <ResponsiveContainer>
            <BarChart data={points}>
              {grid}
              {xAxis}
              <YAxis {...AXIS} width={40} />
              <Tooltip {...TOOLTIP} cursor={{ fill: '#ffffff08' }} />
              <Bar dataKey="outMb" name="MB out" fill="#ffc23d" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </Frame>
      </Panel>
      <Panel title="CPU % · memory MB" delay={180}>
        <Frame>
          <ResponsiveContainer>
            <ComposedChart data={points}>
              {grid}
              {xAxis}
              <YAxis {...AXIS} width={40} />
              <Tooltip {...TOOLTIP} />
              <Area
                dataKey="serverMb"
                name="memory MB"
                stroke="#a78bfa"
                fill="#a78bfa22"
                type="monotone"
              />
              <Line
                dataKey="cpuPercent"
                name="CPU %"
                stroke="#3ddc97"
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
              {grid}
              {xAxis}
              <YAxis {...AXIS} width={40} />
              <Tooltip {...TOOLTIP} />
              <Area
                dataKey="waitMaxMs"
                name="worst"
                stroke="#ff4d5e"
                fill="#ff4d5e1a"
                type="monotone"
              />
              <Line
                dataKey="waitP99Ms"
                name="99% under"
                stroke="#ffb020"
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
