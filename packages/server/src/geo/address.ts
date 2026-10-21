import { isIPv4, isIPv6 } from 'node:net';

/** An address as the place table keys it: IPv4 as its number, IPv6 as its 16 bytes in a hex
 *  string — both order the same way their addresses do. */
export type AddressKey = { family: 4; key: number } | { family: 6; key: string };

const IPV4_MAPPED = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i;
const IPV6_GROUPS = 8;
const HEX_PER_GROUP = 4;
const BITS_PER_OCTET = 8;

function ipv4Number(address: string): number {
  return address
    .split('.')
    .reduce((number, octet) => number * 2 ** BITS_PER_OCTET + Number(octet), 0);
}

/** The eight groups of an IPv6 address, `::` filled in and a trailing IPv4 part turned into
 *  its two groups. */
function ipv6Groups(address: string): string[] {
  const [head = '', tail] = address.split('::');
  const part = (text: string) => (text === '' ? [] : text.split(':'));
  const expand = (groups: string[]) =>
    groups.flatMap((group) => {
      if (!group.includes('.')) return [group];
      const number = ipv4Number(group);
      return [Math.floor(number / 0x10000).toString(16), (number % 0x10000).toString(16)];
    });
  const front = expand(part(head));
  const back = tail === undefined ? [] : expand(part(tail));
  const missing = IPV6_GROUPS - front.length - back.length;
  return [...front, ...Array.from({ length: Math.max(0, missing) }, () => '0'), ...back];
}

/** The key of an address, or null for anything that is not one. An IPv4 address wrapped in
 *  IPv6 (`::ffff:1.2.3.4`, as Node reports some) is the IPv4 address. */
export function addressKey(address: string): AddressKey | null {
  const mapped = IPV4_MAPPED.exec(address)?.[1];
  const plain = mapped ?? address;
  if (isIPv4(plain)) return { family: 4, key: ipv4Number(plain) };
  if (!isIPv6(plain)) return null;
  const key = ipv6Groups(plain)
    .map((group) => group.padStart(HEX_PER_GROUP, '0'))
    .join('')
    .toLowerCase();
  return { family: 6, key };
}
