import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { finishLogin, startLogin } from './login.ts';
import { hashPassword } from './password.ts';
import { closeSessions, isSession } from './sessions.ts';

const NOW = Date.UTC(2026, 9, 21, 20, 0, 0);
const OWNER = { user: 'owner', password: 'correct horse', address: '203.0.113.9' };
let sent: string[] = [];

async function send(text: string): Promise<boolean> {
  sent.push(text);
  return true;
}

function codeSent(): string {
  return /(\d{6})/.exec(sent.at(-1) ?? '')?.[1] ?? '';
}

beforeEach(() => {
  process.env.SVOYAK_DATA_DIR = mkdtempSync(join(tmpdir(), 'svoyak-admin-'));
  process.env.SVOYAK_ADMIN_USER = 'owner';
  process.env.SVOYAK_ADMIN_PASSWORD_HASH = hashPassword('correct horse');
  sent = [];
});

afterEach(() => {
  closeSessions();
  process.env.SVOYAK_ADMIN_LOGINS_PER_15_MIN = '0';
});

describe('signing in', () => {
  it('sends a code to Telegram for the right password, and opens a session for the right code', async () => {
    const started = await startLogin(OWNER, send, NOW);
    if (!started.ok) throw new Error(started.why);

    const session = finishLogin(started.challenge, codeSent(), NOW + 1_000);

    expect(sent).toHaveLength(1);
    expect(isSession(session ?? undefined, NOW + 2_000)).toBe(true);
  });

  it('says only "wrong" for a wrong password or user, and sends nothing', async () => {
    const wrongPassword = await startLogin({ ...OWNER, password: 'nope' }, send, NOW);
    const wrongUser = await startLogin({ ...OWNER, user: 'admin' }, send, NOW);

    expect([wrongPassword, wrongUser]).toEqual([
      { ok: false, why: 'wrong' },
      { ok: false, why: 'wrong' },
    ]);
    expect(sent).toEqual([]);
  });

  it('lets nobody in while no owner is set', async () => {
    process.env.SVOYAK_ADMIN_USER = '';

    expect(await startLogin({ ...OWNER, user: '' }, send, NOW)).toEqual({
      ok: false,
      why: 'wrong',
    });
  });

  it('refuses a code past its five minutes, and a code used twice', async () => {
    const late = await startLogin(OWNER, send, NOW);
    const twice = await startLogin(OWNER, send, NOW);
    if (!late.ok || !twice.ok) throw new Error('not started');
    const code = codeSent();

    const tooLate = finishLogin(late.challenge, code, NOW + 5 * 60 * 1000);
    const first = finishLogin(twice.challenge, code, NOW);
    const again = finishLogin(twice.challenge, code, NOW);

    expect(tooLate).toBeNull();
    expect(first).not.toBeNull();
    expect(again).toBeNull();
  });

  it('throws a code away after five wrong guesses', async () => {
    const started = await startLogin(OWNER, send, NOW);
    if (!started.ok) throw new Error(started.why);

    for (let guess = 0; guess < 5; guess++) finishLogin(started.challenge, '000000x', NOW);

    expect(finishLogin(started.challenge, codeSent(), NOW)).toBeNull();
  });

  it('stops an address guessing passwords at speed', async () => {
    process.env.SVOYAK_ADMIN_LOGINS_PER_15_MIN = '2';
    const stranger = { ...OWNER, password: 'guess', address: '198.51.100.7' };

    const tries = [];
    for (let attempt = 0; attempt < 3; attempt++) tries.push(await startLogin(stranger, send, NOW));

    expect(tries.at(-1)).toEqual({ ok: false, why: 'tooMany' });
  });

  it('says so when Telegram could not be reached', async () => {
    expect(await startLogin(OWNER, async () => false, NOW)).toEqual({ ok: false, why: 'unsent' });
  });
});
