import type { NetworkInterfaceInfo } from 'node:os';
import { describe, expect, it } from 'vitest';
import { networkInfo } from './network.ts';

const address = (value: string, family: 'IPv4' | 'IPv6', internal = false): NetworkInterfaceInfo =>
  ({
    address: value,
    family,
    internal,
    netmask: '',
    mac: '',
    cidr: null,
  }) as NetworkInterfaceInfo;

describe('networkInfo', () => {
  it('lists the machine’s own IPv4 addresses, leaving out loopback and IPv6', () => {
    const info = networkInfo(undefined, {
      lo0: [address('127.0.0.1', 'IPv4', true)],
      en0: [address('fe80::1', 'IPv6'), address('192.168.1.20', 'IPv4')],
    });

    expect(info).toEqual({ publicUrl: null, lanAddresses: ['192.168.1.20'] });
  });

  it("takes the machine's addresses it is given, in place of a container's own", () => {
    const info = networkInfo(
      undefined,
      { eth0: [address('172.18.0.2', 'IPv4')] },
      ' 192.168.50.159, 10.0.0.4 ',
    );

    expect(info.lanAddresses).toEqual(['192.168.50.159', '10.0.0.4']);
  });

  it('gives the published address, without a trailing slash, when there is one', () => {
    expect(networkInfo('https://svoyak.example/', {}).publicUrl).toBe('https://svoyak.example');
    expect(networkInfo('  ', {}).publicUrl).toBeNull();
  });
});
