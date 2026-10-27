import { afterEach, describe, expect, it, vi } from 'vitest';
import { deviceStorage } from '@/lib/deviceStorage';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('deviceStorage', () => {
  it("is the browser's own storage when it may be reached", () => {
    const localStorage = { getItem: (key: string) => `kept ${key}` };
    vi.stubGlobal('window', { localStorage });

    expect(deviceStorage().getItem('svoyak.keys')).toBe('kept svoyak.keys');
  });

  it('holds nothing when reaching the storage throws — site data blocked', () => {
    const blocked = {};
    Object.defineProperty(blocked, 'localStorage', {
      get: () => {
        throw new DOMException('The operation is insecure.', 'SecurityError');
      },
    });
    vi.stubGlobal('window', blocked);

    expect(deviceStorage().getItem('svoyak.keys')).toBeNull();
  });

  it('holds nothing outside a browser', () => {
    expect(deviceStorage().getItem('svoyak.keys')).toBeNull();
  });
});
