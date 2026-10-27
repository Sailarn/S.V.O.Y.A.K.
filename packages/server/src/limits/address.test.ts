import type { IncomingMessage } from 'node:http';
import { afterEach, describe, expect, it } from 'vitest';
import { clientAddress } from './address.ts';

afterEach(() => {
  delete process.env.SVOYAK_TRUST_PROXY;
});

function request(forwardedFor?: string): IncomingMessage {
  return {
    socket: { remoteAddress: '127.0.0.1' },
    headers: forwardedFor === undefined ? {} : { 'x-forwarded-for': forwardedFor },
  } as unknown as IncomingMessage;
}

describe('clientAddress', () => {
  it('is the connecting address when no proxy is trusted, whatever the header says', () => {
    expect(clientAddress(request('203.0.113.9'))).toBe('127.0.0.1');
  });

  it('is the address the trusted proxy added last', () => {
    process.env.SVOYAK_TRUST_PROXY = '1';

    expect(clientAddress(request('10.0.0.1, 203.0.113.9'))).toBe('203.0.113.9');
  });

  it('is the connecting address when a trusted proxy sent no header', () => {
    process.env.SVOYAK_TRUST_PROXY = '1';

    expect(clientAddress(request())).toBe('127.0.0.1');
  });
});
