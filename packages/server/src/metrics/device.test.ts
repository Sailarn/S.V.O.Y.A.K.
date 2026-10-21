import { describe, expect, it } from 'vitest';
import { deviceOf, deviceParts } from './device.ts';

const IPHONE_APP =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
const MAC_CHROME =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
const WINDOWS_EDGE =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0';

describe('deviceParts', () => {
  it('takes the first system and browser that match', () => {
    expect(deviceParts(WINDOWS_EDGE)).toEqual({ system: 'Windows', browser: 'Edge' });
    expect(deviceParts(IPHONE_APP)).toEqual({ system: 'iPhone', browser: 'app' });
  });

  it('says unknown for an agent it cannot read', () => {
    expect(deviceParts('curl/8.0')).toEqual({ system: 'unknown', browser: 'other' });
  });
});

describe('deviceOf', () => {
  it('names the device and the browser', () => {
    expect(deviceOf(MAC_CHROME)).toBe('Mac · Chrome');
  });
});
