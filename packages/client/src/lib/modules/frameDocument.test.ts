import { describe, expect, it } from 'vitest';
import { SCRIPT_LINES_SLOT } from '@/lib/modules/bridgeScript';
import {
  frameDocument,
  inlineBundle,
  MODULE_POLICY,
  scriptLines,
} from '@/lib/modules/frameDocument';

describe('inlineBundle', () => {
  it("puts the module's own scripts and styles inline, from its files", () => {
    const html = '<link rel="stylesheet" href="style.css"><script src="./play.js"></script>';

    expect(inlineBundle(html, { 'style.css': 'b{}', 'play.js': 'go()' })).toBe(
      '<style>b{}</style><script data-module-file="play.js">go()\n//# sourceURL=play.js</script>',
    );
  });

  it('drops a script or style from outside the bundle rather than fetch it', () => {
    const html =
      '<script src="https://evil.example/x.js"></script><link rel="stylesheet" href="//cdn/x.css">';

    expect(inlineBundle(html, {})).toBe('');
  });

  it("doesn't let a script's own text close its element and slip markup past", () => {
    const page = inlineBundle('<script src="a.js"></script>', {
      'a.js': 'x = "</script><img src=https://evil.example>"',
    });

    expect(page).not.toContain('</script><img');
  });
});

describe('frameDocument', () => {
  const page = frameDocument({
    html: '<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="default-src *"></head><body>hi</body></html>',
    code: {},
    theme: ':root{--sv-surface-2:#111}',
    bridge: 'window.svoyak={}',
  });

  it("puts the game's policy, WebRTC switch-off, theme and bridge before anything the module wrote", () => {
    const at = (needle: string) => page.indexOf(needle);

    expect(at(MODULE_POLICY)).toBeGreaterThan(-1);
    expect(at('RTCPeerConnection')).toBeLessThan(at('<body>'));
    expect(at('--sv-surface-2')).toBeLessThan(at('<body>'));
    expect(at('window.svoyak')).toBeLessThan(at('<body>'));
  });

  it("drops a policy the module brings: the game's is the only one", () => {
    expect(page).not.toContain('default-src *');
  });

  it('keeps no network in the policy at all', () => {
    expect(MODULE_POLICY).toContain("connect-src 'none'");
    expect(MODULE_POLICY).toContain("default-src 'none'");
    expect(MODULE_POLICY).not.toMatch(/https?:/);
  });
});

describe('scriptLines', () => {
  it("says where each of the module's scripts starts in the page, and how long it is", () => {
    const page = frameDocument({
      html: '<body>\n<script src="util.js"></script>\n<script src="play.js"></script></body>',
      code: { 'util.js': 'one()', 'play.js': 'first()\nsecond()\nthird()' },
      theme: '',
      bridge: `const scripts = ${SCRIPT_LINES_SLOT};`,
    });
    const lineOf = (needle: string) => page.slice(0, page.indexOf(needle)).split('\n').length;

    const found = scriptLines(page);

    expect(found.map(({ file, line }) => [file, line])).toEqual([
      ['util.js', lineOf('one()')],
      ['play.js', lineOf('first()')],
    ]);
    expect(lineOf('third()') - (found[1]?.line ?? 0) + 1).toBe(3);
    expect(page).toContain(`const scripts = ${JSON.stringify(found)};`);
  });
});
