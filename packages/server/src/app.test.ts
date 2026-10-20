import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createSvoyakServer, type SvoyakServer } from './server.ts';

const built = mkdtempSync(join(tmpdir(), 'svoyak-client-'));
let server: SvoyakServer;
let base: string;

beforeAll(() => {
  mkdirSync(join(built, 'assets'));
  writeFileSync(join(built, 'index.html'), '<!doctype html><title>S.V.O.Y.A.K</title>');
  writeFileSync(join(built, 'assets', 'app-1a2b.js'), 'console.log(1)');
  writeFileSync(join(built, 'icon.svg'), '<svg/>');
});

beforeEach(async () => {
  process.env.SVOYAK_CLIENT_DIR = built;
  server = createSvoyakServer();
  await new Promise<void>((resolve) => server.http.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.http.address() as AddressInfo).port}`;
});

afterEach(() => server.close());

afterAll(() => {
  delete process.env.SVOYAK_CLIENT_DIR;
});

describe('the built client', () => {
  it('is served at the root, always checked again', async () => {
    const response = await fetch(`${base}/`);

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/html');
    expect(response.headers.get('cache-control')).toBe('no-cache');
    expect(response.headers.get('x-frame-options')).toBe('DENY');
    expect(await response.text()).toContain('S.V.O.Y.A.K');
  });

  it('answers the app’s own routes with the page, so a room link opens it', async () => {
    const response = await fetch(`${base}/room/abc123`);

    expect(response.status).toBe(200);
    expect(await response.text()).toContain('S.V.O.Y.A.K');
  });

  it('serves a built file with its type, an asset cached for good', async () => {
    const script = await fetch(`${base}/assets/app-1a2b.js`);
    const icon = await fetch(`${base}/icon.svg`);

    expect(script.headers.get('content-type')).toContain('text/javascript');
    expect(script.headers.get('cache-control')).toContain('immutable');
    expect(icon.headers.get('content-type')).toBe('image/svg+xml');
  });

  it('answers a file that is not there with 404, not the page', async () => {
    const response = await fetch(`${base}/assets/gone-9z.js`);

    expect(response.status).toBe(404);
  });

  it('never serves anything outside the built folder', async () => {
    const response = await fetch(`${base}/..%2F..%2Fetc%2Fpasswd`);

    expect(await response.text()).not.toContain('root:');
  });

  it('answers an API address nothing serves with 404, not the page', async () => {
    const response = await fetch(`${base}/api/nothing-here`);

    expect(response.status).toBe(404);
    expect(response.headers.get('content-type')).toContain('application/json');
  });

  it('leaves the API alone', async () => {
    const response = await fetch(`${base}/api/health`);

    expect(response.headers.get('content-type')).toContain('application/json');
  });
});

describe('without a built client', () => {
  it('serves nothing but the API, as in development', async () => {
    delete process.env.SVOYAK_CLIENT_DIR;

    const response = await fetch(`${base}/`);

    expect(response.status).toBe(404);
  });
});
