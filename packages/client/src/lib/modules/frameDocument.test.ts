import { describe, expect, it } from 'vitest';
import { frameDocument, linkBundle, MODULE_POLICY } from '@/lib/modules/frameDocument';

describe('linkBundle', () => {
  it("points the module's own scripts and styles at the URLs the game made of them", () => {
    const html = '<link rel="stylesheet" href="style.css"><script src="./play.js"></script>';

    expect(linkBundle(html, { 'style.css': 'blob:a', 'play.js': 'blob:b' })).toBe(
      '<link rel="stylesheet" href="blob:a"><script src="blob:b"></script>',
    );
  });

  it('drops a script or style from outside the bundle rather than fetch it', () => {
    const html =
      '<script src="https://evil.example/x.js"></script><link rel="stylesheet" href="//cdn/x.css">';

    expect(linkBundle(html, {})).toBe('');
  });
});

describe('frameDocument', () => {
  const page = frameDocument({
    html: '<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="default-src *"></head><body>hi</body></html>',
    urls: {},
    theme: ':root{--sv-surface-2:#111}',
    bridge: 'window.svoyak={}',
  });

  it("puts the game's policy, WebRTC switch-off, theme and bridge before anything the module wrote", () => {
    const at = (needle: string) => page.indexOf(needle);

    expect(at(MODULE_POLICY)).toBeGreaterThan(-1);
    expect(at('RTCPeerConnection')).toBeLessThan(at('<body>'));
    expect(at('--sv-surface-2')).toBeLessThan(at('<body>'));
    expect(at('window.svoyak')).toBeLessThan(at('default-src *'));
  });

  it('keeps no network in the policy at all', () => {
    expect(MODULE_POLICY).toContain("connect-src 'none'");
    expect(MODULE_POLICY).toContain("default-src 'none'");
    expect(MODULE_POLICY).not.toMatch(/https?:/);
  });
});
