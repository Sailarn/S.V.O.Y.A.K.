/** What a build was made from: the released version the deploy read off the last tag, and
 *  the release name it gave the build (`<date>-<time>-<commit>`, the same name Sentry and the
 *  admin show). Neither is there in a build made by hand. */
interface Build {
  version?: string | undefined;
  release?: string | undefined;
}

/** A build made by hand, from whatever is on the developer's disk. */
const HAND_BUILT = 'dev';

/** The app's version and the commit it was built from: `v2.0.0 · 487f617`. */
export function appVersion(
  build: Build = { version: import.meta.env.VITE_VERSION, release: import.meta.env.VITE_RELEASE },
): string {
  const version = build.version || HAND_BUILT;
  const commit = build.release?.split('-').at(-1);
  return commit ? `${version} · ${commit}` : version;
}
