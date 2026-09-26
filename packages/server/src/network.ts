import type { NetworkInterfaceInfo } from 'node:os';
import type { NetworkInfo } from '@svoyak/protocol';

/** Where this server can be reached from other devices (D-99): its published address when
 *  one is set, and its own addresses on the local networks it is on — IPv4, the kind every
 *  phone camera's QR reader opens. */
export function networkInfo(
  publicUrl: string | undefined,
  interfaces: NodeJS.Dict<NetworkInterfaceInfo[]>,
): NetworkInfo {
  const lanAddresses = Object.values(interfaces)
    .flatMap((addresses) => addresses ?? [])
    .filter((address) => address.family === 'IPv4' && !address.internal)
    .map((address) => address.address);
  const published = publicUrl?.trim().replace(/\/+$/, '');
  return { publicUrl: published ? published : null, lanAddresses };
}
