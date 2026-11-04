import type { MonthSummary } from '@svoyak/protocol';
import { bytes } from '@/format';
import { Panel } from '@/Panel';

const MINUTES_PER_DAY = 24 * 60;

type Row = [label: string, value: (month: MonthSummary) => string];

const ROWS: Row[] = [
  ['Traffic out', (month) => bytes(month.bytesOut)],
  ['Traffic in', (month) => (month.bytesIn === null ? '—' : bytes(month.bytesIn))],
  ['Most people at once', (month) => String(month.peakPeople)],
  ['Most connections', (month) => String(month.peakConnections)],
  ['Most games at once', (month) => String(month.peakGames)],
  ['Rooms opened', (month) => String(month.roomsOpened)],
  ['Games started · finished', (month) => `${month.gamesStarted} · ${month.gamesFinished}`],
  [
    'CPU average · peak',
    (month) =>
      `${month.averageCpuPercent === null ? '—' : `${month.averageCpuPercent}%`} · ${month.peakCpuPercent}%`,
  ],
  ['Memory peak', (month) => `${month.peakMemoryMb} MB`],
  [
    'Least free memory',
    (month) => (month.leastFreeMemoryMb === null ? '—' : `${month.leastFreeMemoryMb} MB`),
  ],
  ['Worst server delay', (month) => `${month.worstWaitMs} ms`],
  ['Turned away by limits', (month) => String(month.refused)],
  ['Recorded', (month) => `${(month.minutesRecorded / MINUTES_PER_DAY).toFixed(1)} days`],
];

/** This month beside the last (D-169): what a host must carry, to weigh one against another. */
export function Months({ months }: { months: MonthSummary[] }) {
  return (
    <Panel
      title="Months"
      delay={350}
      hint="This calendar month (UTC) beside the last: traffic out and in, the most people, connections and games at once, rooms opened, and games started and finished."
    >
      <div className="overflow-x-auto">
        <table className="w-full text-left font-mono text-xs">
          <thead className="text-muted">
            <tr>
              <th className="py-2 pr-4 font-normal" />
              {months.map((month) => (
                <th key={month.month} className="py-2 pr-4 font-normal">
                  {month.month}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ROWS.map(([label, value]) => (
              <tr key={label} className="border-t border-line">
                <td className="py-1.5 pr-4 text-muted">{label}</td>
                {months.map((month) => (
                  <td key={month.month} className="py-1.5 pr-4">
                    {value(month)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}
