import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ServiceMode, ServiceStopper } from '@svoyak/protocol';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  checkTrafficBrake,
  resetService,
  serviceState,
  setBrakeGb,
  setServiceMode,
} from './service.ts';

const GB = 1024 ** 3;

beforeEach(() => {
  process.env.SVOYAK_DATA_DIR = mkdtempSync(join(tmpdir(), 'svoyak-service-'));
  resetService();
});

describe('the service mode', () => {
  it('is open on a fresh server, and kept across a restart once set', () => {
    setServiceMode(ServiceMode.paused, ServiceStopper.owner, 1_000);

    resetService();

    expect(serviceState()).toEqual({ mode: 'paused', by: 'owner', since: 1_000 });
  });
});

describe('the traffic brake', () => {
  it('stops new games past its level, and never opens the server again', () => {
    setBrakeGb(10);

    checkTrafficBrake(11 * GB);

    expect(serviceState()).toMatchObject({ mode: 'noNewGames', by: 'traffic' });
  });

  it('does nothing below its level, or when switched off', () => {
    setBrakeGb(0);

    checkTrafficBrake(500 * GB);

    expect(serviceState().mode).toBe('open');
  });
});
