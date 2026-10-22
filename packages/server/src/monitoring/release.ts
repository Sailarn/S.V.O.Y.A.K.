/** The release this process runs, as the deploy named it (`<date>-<time>-<commit>`), which
 *  the image carries as `SVOYAK_RELEASE` (D-183); null when run from a checkout. */
export function runningRelease(): string | null {
  return process.env.SVOYAK_RELEASE || null;
}
