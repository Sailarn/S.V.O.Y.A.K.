import { describe, expect, it } from 'vitest';
import { hashPassword, passwordMatches } from './password.ts';

describe('passwords', () => {
  it('matches the password it was made from, and nothing else', () => {
    const stored = hashPassword('correct horse');

    expect(passwordMatches('correct horse', stored)).toBe(true);
    expect(passwordMatches('correct hors', stored)).toBe(false);
  });

  it('never keeps the password itself', () => {
    expect(hashPassword('correct horse')).not.toContain('correct');
  });

  it('matches nothing against a missing or malformed setting', () => {
    expect(passwordMatches('anything', undefined)).toBe(false);
    expect(passwordMatches('anything', 'plain-text')).toBe(false);
  });
});
