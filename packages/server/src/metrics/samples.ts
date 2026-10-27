import type { Sample } from '@svoyak/protocol';
import { historyDb } from './history.ts';

export function recordSample(sample: Sample): void {
  historyDb()
    .prepare(
      `insert or replace into samples (at, connections, rooms, occupied, playing, hosts,
         players, watchers, server_mb, free_mb, cpu_percent, wait_p99_ms, wait_max_ms, bytes_out,
         bytes_in)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      sample.at,
      sample.connections,
      sample.rooms,
      sample.occupied,
      sample.playing,
      sample.hosts,
      sample.players,
      sample.watchers,
      sample.serverMb,
      sample.freeMb,
      sample.cpuPercent,
      sample.waitP99Ms,
      sample.waitMaxMs,
      sample.bytesOut,
      sample.bytesIn,
    );
}

/** The samples from `from` on, gathered into buckets of `bucketMs`: the busiest moment of
 *  each for the counts and the waits, the traffic summed. */
export function samplesSince(from: number, bucketMs: number): Sample[] {
  const rows = historyDb()
    .prepare(
      // Numbers arrive as reals: cast, or the division keeps its fraction.
      `select (at / cast(? as integer)) * cast(? as integer) as bucket, max(connections) as connections, max(rooms) as rooms,
         max(occupied) as occupied, max(playing) as playing,
         max(coalesce(hosts, 0)) as hosts, max(coalesce(players, 0)) as players,
         max(coalesce(watchers, 0)) as watchers, max(server_mb) as serverMb,
         min(free_mb) as freeMb, max(cpu_percent) as cpuPercent,
         max(wait_p99_ms) as waitP99Ms, max(wait_max_ms) as waitMaxMs,
         sum(bytes_out) as bytesOut, sum(bytes_in) as bytesIn
       from samples where at >= ? group by bucket order by bucket`,
    )
    .all(bucketMs, bucketMs, from);
  return rows.map(({ bucket, ...rest }) => ({ at: bucket, ...rest })) as unknown as Sample[];
}
