import type { NetworkInfo } from '@svoyak/protocol';

const LOOPBACK = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

/** Home and office networks' own address ranges, most common first: the address a phone
 *  at the same table can reach, rather than a VPN's or a container's. */
const PRIVATE_RANGES = [/^192\.168\./, /^10\./, /^172\.(1[6-9]|2\d|3[01])\./];

function homeAddress(addresses: string[]): string | undefined {
  for (const range of PRIVATE_RANGES) {
    const found = addresses.find((address) => range.test(address));
    if (found) return found;
  }
  return addresses[0];
}

/** Where another device opens the game (D-99): the server's published address when it has
 *  one; this page's own address when it was not opened on this machine alone; otherwise —
 *  a host running it at home on `localhost` — this machine's address on its network, on
 *  this page's own port. Null while that address is still unknown. */
export function externalOrigin(
  page: Pick<Location, 'protocol' | 'hostname' | 'port' | 'origin'>,
  network: NetworkInfo | null,
): string | null {
  if (network?.publicUrl) return network.publicUrl;
  if (!LOOPBACK.has(page.hostname)) return page.origin;
  if (!network) return null;
  const home = homeAddress(network.lanAddresses);
  if (!home) return page.origin;
  return `${page.protocol}//${home}${page.port ? `:${page.port}` : ''}`;
}
