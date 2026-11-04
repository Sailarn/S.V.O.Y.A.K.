import type { LiveConnection } from '@svoyak/protocol';
import { ago } from '@/format';
import { Panel } from '@/Panel';
import { placeLabel } from '@/place';

const HEADINGS = ['Since', 'Address', 'Place', 'Device', 'Who', 'Game'];

/** Every connection open now (D-170): the address, shown here only, never kept. */
export function LiveConnections({
  connections,
  gameNames,
  onOpen,
}: {
  connections: LiveConnection[];
  gameNames: Map<string, string>;
  onOpen: (roomId: string) => void;
}) {
  return (
    <Panel
      title={`Connected now · ${connections.length}`}
      delay={390}
      hint="Every open connection right now: its address, the place the address is in (DB-IP), the device, and the game and role it is in, if any."
    >
      {connections.length === 0 ? (
        <p className="text-sm text-muted">Nobody right now.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left font-mono text-xs">
            <thead className="text-muted">
              <tr>
                {HEADINGS.map((heading) => (
                  <th key={heading} className="py-2 pr-4 font-normal whitespace-nowrap">
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {connections.map((each) => (
                <tr key={`${each.address}:${each.since}`} className="border-t border-line">
                  <td className="py-2 pr-4 whitespace-nowrap text-muted">{ago(each.since)}</td>
                  <td className="py-2 pr-4 whitespace-nowrap">{each.address}</td>
                  <td className="py-2 pr-4 whitespace-nowrap">{placeLabel(each.place)}</td>
                  <td className="py-2 pr-4 whitespace-nowrap text-muted">
                    {each.system} · {each.browser}
                  </td>
                  <td className="py-2 pr-4 whitespace-nowrap">
                    {each.role ? `${each.name ?? '—'} (${each.role})` : 'not in a game'}
                  </td>
                  <td className="py-2 pr-4 whitespace-nowrap">
                    {each.roomId ? (
                      <button
                        type="button"
                        onClick={() => each.roomId && onOpen(each.roomId)}
                        className="text-amber hover:underline"
                      >
                        {gameNames.get(each.roomId) ?? 'open'}
                      </button>
                    ) : (
                      '—'
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}
