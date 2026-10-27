/** The app's version, and the build it is: the commit the deploy named its release after
 *  (`<date>-<time>-<commit>`), the same name Sentry and the admin show. */
const VERSION = 'v1.0.0';

export function appVersion(release = import.meta.env.VITE_RELEASE): string {
  const commit = release?.split('-').at(-1);
  return commit ? `${VERSION} · ${commit}` : VERSION;
}
