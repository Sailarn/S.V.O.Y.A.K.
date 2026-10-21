import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { logIn } from './login.ts';
import { hashPassword } from './password.ts';
import { closeSessions, isSession } from './sessions.ts';

const NOW = Date.UTC(2026, 9, 21, 20, 0, 0);
const OWNER = { user: 'owner', password: 'correct horse', address: '203.0.113.9' };

beforeEach(() => {
  process.env.SVOYAK_DATA_DIR = mkdtempSync(join(tmpdir(), 'svoyak-admin-'));
  process.env.SVOYAK_ADMIN_USER = 'owner';
  process.env.SVOYAK_ADMIN_PASSWORD_HASH = hashPassword('correct horse');
});

afterEach(() => {
  closeSessions();
  process.env.SVOYAK_ADMIN_LOGINS_PER_15_MIN = '0';
  process.env.SVOYAK_ADMIN_FAILURES_PER_HOUR = '0';
});

describe('signing in', () => {
  it('opens a session for the right username and password', () => {
    const result = logIn(OWNER, NOW);

    expect(result.ok && isSession(result.session, NOW + 1_000)).toBe(true);
  });

  it('says only "wrong" for a wrong password or user', () => {
    expect([
      logIn({ ...OWNER, password: 'nope' }, NOW),
      logIn({ ...OWNER, user: 'admin' }, NOW),
    ]).toEqual([
      { ok: false, why: 'wrong' },
      { ok: false, why: 'wrong' },
    ]);
  });

  it('lets nobody in while no owner is set', () => {
    process.env.SVOYAK_ADMIN_USER = '';

    expect(logIn({ ...OWNER, user: '' }, NOW)).toEqual({ ok: false, why: 'wrong' });
  });

  it('stops one address guessing at speed', () => {
    process.env.SVOYAK_ADMIN_LOGINS_PER_15_MIN = '2';
    const stranger = { ...OWNER, password: 'guess', address: '198.51.100.7' };

    const tries = [logIn(stranger, NOW), logIn(stranger, NOW), logIn(stranger, NOW)];

    expect(tries.at(-1)).toEqual({ ok: false, why: 'tooMany' });
  });

  it('stops guessing spread over many addresses, the owner too, until the hour is out', () => {
    process.env.SVOYAK_ADMIN_FAILURES_PER_HOUR = '3';
    for (let address = 0; address < 3; address++) {
      logIn({ ...OWNER, password: 'guess', address: `198.51.100.${address}` }, NOW);
    }

    const blocked = logIn(OWNER, NOW);
    const later = logIn(OWNER, NOW + 60 * 60 * 1000);

    expect(blocked).toEqual({ ok: false, why: 'tooMany' });
    expect(later.ok).toBe(true);
  });
});
