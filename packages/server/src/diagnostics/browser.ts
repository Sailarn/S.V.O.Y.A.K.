import { BROWSER_COOKIE } from '@svoyak/protocol';

/** The browser's name from a request's cookies (D-137), or null for one the page never named. */
export function browserOf(cookieHeader: string | undefined): string | null {
  for (const pair of (cookieHeader ?? '').split(';')) {
    const [name, value] = pair.trim().split('=');
    if (name === BROWSER_COOKIE && value) return value.slice(0, 40);
  }
  return null;
}
