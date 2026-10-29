import type { NetworkInterfaceInfo } from 'node:os';
import type { NetworkInfo } from '@svoyak/protocol';

/** Where this server can be reached from other devices (D-99): its published address when
 *  one is set, and its own addresses on the local networks it is on — IPv4, the kind every
 *  phone camera's QR reader opens. `hostAddresses` (`SVOYAK_LAN_ADDRESSES`, comma-separated)
 *  stands in for them when the server runs in a container, where its own are the
 *  container's, which no phone can reach. */
export function networkInfo(
  publicUrl: string | undefined,
  interfaces: NodeJS.Dict<NetworkInterfaceInfo[]>,
  hostAddresses?: string,
): NetworkInfo {
  const given = (hostAddresses ?? '')
    .split(',')
    .map((address) => address.trim())
    .filter(Boolean);
  const lanAddresses =
    given.length > 0
      ? given
      : Object.values(interfaces)
          .flatMap((addresses) => addresses ?? [])
          .filter((address) => address.family === 'IPv4' && !address.internal)
          .map((address) => address.address);
  const published = publicUrl?.trim().replace(/\/+$/, '');
  return { publicUrl: published ? published : null, lanAddresses };
}
