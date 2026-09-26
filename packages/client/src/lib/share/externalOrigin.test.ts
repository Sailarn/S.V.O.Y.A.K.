import { describe, expect, it } from 'vitest';
import { externalOrigin } from '@/lib/share/externalOrigin';

const page = (origin: string) => {
  const url = new URL(origin);
  return { protocol: url.protocol, hostname: url.hostname, port: url.port, origin: url.origin };
};

describe('externalOrigin', () => {
  it('uses the published address whenever there is one', () => {
    const network = { publicUrl: 'https://svoyak.example', lanAddresses: ['192.168.1.20'] };

    expect(externalOrigin(page('http://localhost:5173'), network)).toBe('https://svoyak.example');
  });

  it('keeps a page opened on an address others can reach', () => {
    const network = { publicUrl: null, lanAddresses: ['192.168.1.20'] };

    expect(externalOrigin(page('http://192.168.1.20:5173'), network)).toBe(
      'http://192.168.1.20:5173',
    );
  });

  it('puts this machine’s home address in place of localhost, on the page’s own port', () => {
    const network = { publicUrl: null, lanAddresses: ['100.64.0.2', '10.0.0.5', '192.168.1.20'] };

    expect(externalOrigin(page('http://localhost:5173'), network)).toBe('http://192.168.1.20:5173');
  });

  it('knows nothing yet before the server has said', () => {
    expect(externalOrigin(page('http://localhost:5173'), null)).toBeNull();
  });
});
