// A module's page as its frame gets it (docs/03-modules.md §7, §10): the game's own pieces
// first — the content policy, the WebRTC switch-off, the theme, the bridge — then the module's
// HTML, its scripts and styles turned into `blob:` URLs the policy lets through. Nothing the
// module writes comes before the game's, so nothing it writes can undo them.

/** No request leaves the frame (§10): only what the game hands in as `blob:` or `data:`. */
export const MODULE_POLICY = [
  "default-src 'none'",
  "script-src 'unsafe-inline' blob:",
  "style-src 'unsafe-inline' blob:",
  'img-src blob: data:',
  'media-src blob:',
  'font-src blob: data:',
  "connect-src 'none'",
  "form-action 'none'",
  "base-uri 'none'",
].join('; ');

/** WebRTC is the hole a content policy doesn't cover (§10): a peer connection can reach a
 *  stranger's server with no `connect-src` at all. Gone before the module's first line. */
const NO_WEBRTC = `(() => {
  for (const name of ['RTCPeerConnection', 'webkitRTCPeerConnection', 'RTCDataChannel', 'RTCIceCandidate']) {
    try { Object.defineProperty(window, name, { value: undefined, writable: false, configurable: false }); } catch {}
  }
})();`;

/** A bundle's files, by path: text for code and markup, a URL the game made for each asset. */
export interface ModuleFiles {
  'index.html': string;
  /** Scripts and styles, by their path in the bundle (`play.js`, `style.css`). */
  code: Record<string, string>;
}

const escapeAttribute = (value: string) => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;');

/** Swaps each `<script src>` and `<link rel=stylesheet href>` the module's HTML names for the
 *  URL the game made of that file; one that names a file not in the bundle — or anything off
 *  the bundle — is dropped, to be reported by the checks rather than fetched. */
export function linkBundle(html: string, urls: Record<string, string>): string {
  const local = (path: string) => urls[path.replace(/^\.\//, '')];
  return html
    .replace(
      /<script\b([^>]*?)\bsrc\s*=\s*["']([^"']+)["']([^>]*)>\s*<\/script>/gi,
      (_, before, path, after) => {
        const url = local(path);
        return url ? `<script${before}src="${escapeAttribute(url)}"${after}></script>` : '';
      },
    )
    .replace(
      /<link\b([^>]*?)\bhref\s*=\s*["']([^"']+)["']([^>]*)>/gi,
      (whole, before, path, after) => {
        if (!/rel\s*=\s*["']?stylesheet/i.test(whole)) return whole;
        const url = local(path);
        return url ? `<link${before}href="${escapeAttribute(url)}"${after}>` : '';
      },
    );
}

/** The frame's whole page: the game's head, then the module's own. `theme` is the game's
 *  tokens and kit as CSS; `bridge` the script that gives the module `svoyak.ready()`. */
export function frameDocument(page: {
  html: string;
  urls: Record<string, string>;
  theme: string;
  bridge: string;
}): string {
  const module = linkBundle(page.html, page.urls);
  const head = [
    '<meta charset="utf-8">',
    `<meta http-equiv="Content-Security-Policy" content="${escapeAttribute(MODULE_POLICY)}">`,
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<script>${NO_WEBRTC}</script>`,
    `<style>${page.theme}</style>`,
    `<script>${page.bridge}</script>`,
  ].join('\n');
  // The module's own <head> and <body> come after the game's, inside one document.
  const body = module.replace(/<!doctype[^>]*>/i, '').replace(/<\/?html[^>]*>/gi, '');
  return `<!doctype html>\n<html>\n<head>\n${head}\n</head>\n${body}\n</html>`;
}
