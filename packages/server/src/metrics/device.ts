/** What a screen is, read from its browser's user agent: the system and the browser, each
 *  the first of its list that matches. Order matters — an iPad says "Mac OS X" too, and
 *  Edge says "Chrome". */

const SYSTEMS: ReadonlyArray<readonly [name: string, pattern: RegExp]> = [
  ['iPhone', /iPhone/],
  ['iPad', /iPad/],
  ['Android', /Android/],
  ['Mac', /Mac OS X/],
  ['Windows', /Windows/],
  ['Linux', /Linux/],
];

const BROWSERS: ReadonlyArray<readonly [name: string, pattern: RegExp]> = [
  ['Edge', /Edg\//],
  ['Chrome', /CriOS|Chrome\//],
  ['Firefox', /FxiOS|Firefox\//],
  ['Safari', /Safari\//],
  // An iPhone app's web view, or the home-screen app: WebKit without "Safari".
  ['app', /Mobile\//],
];

const UNKNOWN_SYSTEM = 'unknown';
const OTHER_BROWSER = 'other';

export interface Device {
  system: string;
  browser: string;
}

function firstMatch(
  list: ReadonlyArray<readonly [string, RegExp]>,
  agent: string,
  fallback: string,
): string {
  return list.find(([, pattern]) => pattern.test(agent))?.[0] ?? fallback;
}

export function deviceParts(agent: string): Device {
  return {
    system: firstMatch(SYSTEMS, agent, UNKNOWN_SYSTEM),
    browser: firstMatch(BROWSERS, agent, OTHER_BROWSER),
  };
}

/** "iPhone · Safari", "Mac · Chrome" — enough to tell the table's devices apart. */
export function deviceOf(agent: string): string {
  const { system, browser } = deviceParts(agent);
  return `${system} · ${browser}`;
}
