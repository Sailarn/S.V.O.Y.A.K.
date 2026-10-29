import { SCRIPT_LINES_SLOT } from '@/lib/modules/bridgeScript';

// A module's page as its frame gets it (docs/03-modules.md §7, §10): the game's own pieces
// first — the content policy, WebRTC and beacons switched off, the theme, the bridge — then
// the module's HTML, its own scripts and styles inlined. Nothing the module writes comes before the
// game's, so nothing it writes can undo them.

/** No request leaves the frame (§10): only what the game hands in as `blob:` or `data:`. */
export const MODULE_POLICY = [
  "default-src 'none'",
  "script-src 'unsafe-inline'",
  "style-src 'unsafe-inline'",
  'img-src blob: data:',
  'media-src blob: data:',
  'font-src blob: data:',
  "connect-src 'none'",
  "form-action 'none'",
  "base-uri 'none'",
].join('; ');

/** What a content policy doesn't reliably cover (§10), switched off before the module's first
 *  line: WebRTC — a peer connection can reach a stranger's server with no \`connect-src\` at
 *  all — and \`navigator.sendBeacon\`, which the break-in test caught claiming to have sent. */
const SEALED = `(() => {
  for (const name of ['RTCPeerConnection', 'webkitRTCPeerConnection', 'RTCDataChannel', 'RTCIceCandidate']) {
    try { Object.defineProperty(window, name, { value: undefined, writable: false, configurable: false }); } catch {}
  }
  try { Object.defineProperty(Navigator.prototype, 'sendBeacon', { value: () => false, writable: false, configurable: false }); } catch {}
})();`;

const escapeAttribute = (value: string) => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;');
const unescapeAttribute = (value: string) =>
  value.replaceAll('&quot;', '"').replaceAll('&amp;', '&');

/** The attribute naming which of the module's files an inlined script is. */
const MODULE_FILE_ATTRIBUTE = 'data-module-file';

/** Where each of the module's inlined scripts sits in the finished page — the line its code
 *  starts on, and how many it takes — for the bridge to turn a line of the page, which is all
 *  WebKit reports, back into a line of the module's file. */
export function scriptLines(page: string): { file: string; line: number; lines: number }[] {
  const opening = new RegExp(`<script ${MODULE_FILE_ATTRIBUTE}="([^"]*)">`, 'g');
  return [...page.matchAll(opening)].map((match) => {
    const start = match.index + match[0].length;
    const code = page.slice(start, page.indexOf('</script>', start));
    return {
      file: unescapeAttribute(match[1] ?? ''),
      line: page.slice(0, match.index).split('\n').length,
      lines: code.split('\n').length,
    };
  });
}

/** Code inside an inline `<script>` or `<style>` can't close its own element early. */
const inlined = (code: string, tag: 'script' | 'style') =>
  code.replace(new RegExp(`</${tag}`, 'gi'), `<\\/${tag}`);

/** Puts each `<script src>` and `<link rel=stylesheet href>` the module's HTML names inline,
 *  from the bundle's own files — an opaque-origin frame may not load the page's `blob:` URLs
 *  (§10), and inline code needs nothing fetched at all. One naming a file not in the bundle —
 *  or anything off it — is dropped, for the checks to report, never fetched. */
export function inlineBundle(html: string, code: Record<string, string>): string {
  const local = (path: string) => code[path.replace(/^\.\//, '')];
  return html
    .replace(
      /<script\b[^>]*?\bsrc\s*=\s*["']([^"']+)["'][^>]*>\s*<\/script>/gi,
      (_whole, path: string) => {
        const source = local(path);
        if (source === undefined) return '';
        // Named, so an error in it says which file and line (`scriptLines`, the bridge).
        const file = path.replace(/^\.\//, '');
        return `<script ${MODULE_FILE_ATTRIBUTE}="${escapeAttribute(file)}">${inlined(source, 'script')}\n//# sourceURL=${file.replace(/\s/g, '')}</script>`;
      },
    )
    .replace(/<link\b[^>]*?\bhref\s*=\s*["']([^"']+)["'][^>]*>/gi, (whole, path: string) => {
      if (!/rel\s*=\s*["']?stylesheet/i.test(whole)) return whole;
      const source = local(path);
      return source === undefined ? '' : `<style>${inlined(source, 'style')}</style>`;
    });
}

/** The frame's whole page: the game's head, then the module's own. `theme` is the game's
 *  tokens and kit as CSS; `bridge` the script that gives the module `svoyak.ready()`. */
export function frameDocument(page: {
  html: string;
  code: Record<string, string>;
  theme: string;
  bridge: string;
}): string {
  const module = inlineBundle(page.html, page.code);
  const head = [
    '<meta charset="utf-8">',
    `<meta http-equiv="Content-Security-Policy" content="${escapeAttribute(MODULE_POLICY)}">`,
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<script>${SEALED}</script>`,
    `<style>${page.theme}</style>`,
    `<script>${page.bridge}</script>`,
  ].join('\n');
  // The module's own <head> and <body> come after the game's, inside one document. A policy
  // of its own could only narrow the game's — and block its own inline code — so it goes: the
  // policy is the game's to set.
  const body = module
    .replace(/<!doctype[^>]*>/i, '')
    .replace(/<\/?html[^>]*>/gi, '')
    .replace(/<meta\b[^>]*http-equiv\s*=\s*["']?content-security-policy["']?[^>]*>/gi, '');
  const framePage = `<!doctype html>\n<html>\n<head>\n${head}\n</head>\n${body}\n</html>`;
  // One line in, one line out: filling the slot moves no script to another line.
  const lines = JSON.stringify(scriptLines(framePage)).replaceAll('<', '\\u003c');
  return framePage.replace(SCRIPT_LINES_SLOT, () => lines);
}
