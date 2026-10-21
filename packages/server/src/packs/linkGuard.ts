import { type LookupAddress, lookup } from 'node:dns';
import type { RequestOptions } from 'node:http';
import { BlockList, isIP } from 'node:net';

// Where a link from a stranger's pack may lead: the open internet, never inside (D-167).

/** Lets links reach this machine and its network — for a server whose packs link to its own
 *  LAN, and for the tests' stand-in internet. Off, a link only reaches the open internet. */
export const PRIVATE_LINKS_ENV = 'SVOYAK_LINKS_PRIVATE';

/** Addresses a link from a stranger's pack must never reach: this machine, the private
 *  networks around it, the cloud's metadata service, and everything not routable. */
const PRIVATE_V4 = new BlockList();
const PRIVATE_V6 = new BlockList();
for (const [network, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['224.0.0.0', 3],
] as const) {
  PRIVATE_V4.addSubnet(network, prefix, 'ipv4');
}
for (const [network, prefix] of [
  ['::', 127],
  ['::ffff:0:0', 96],
  ['64:ff9b::', 96],
  ['fc00::', 7],
  ['fe80::', 10],
  ['ff00::', 8],
] as const) {
  PRIVATE_V6.addSubnet(network, prefix, 'ipv6');
}

export const privateAllowed = () => process.env[PRIVATE_LINKS_ENV] === 'allow';

/** Whether an address is one a link may not reach. An IPv4 address written as IPv6 is
 *  judged as the IPv4 one it is; two lists, since one would judge every IPv4 address by the
 *  IPv6 rules too. */
export function isPrivateAddress(address: string): boolean {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address)?.[1];
  if (mapped) return PRIVATE_V4.check(mapped, 'ipv4');
  const family = isIP(address);
  if (family === 0) return true;
  return family === 4 ? PRIVATE_V4.check(address, 'ipv4') : PRIVATE_V6.check(address, 'ipv6');
}

/** The name lookup a link's connection makes, refusing an answer that points inside — at
 *  connect time, so a name can't pass the check and then resolve somewhere else. */
export const guardedLookup: RequestOptions['lookup'] = (hostname, options, callback) => {
  lookup(hostname, { ...options, all: true }, (error, addresses: LookupAddress[]) => {
    if (error) return callback(error, '', 0);
    if (!privateAllowed() && addresses.some(({ address }) => isPrivateAddress(address))) {
      return callback(new Error('it points inside a private network'), '', 0);
    }
    const [first] = addresses;
    if (options.all) return callback(null, addresses);
    return callback(null, first?.address ?? '', first?.family ?? 4);
  });
};
