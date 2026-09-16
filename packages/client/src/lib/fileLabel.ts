/** Archive entries are URI-escaped and often long. A warning has to stay readable at
 *  390px, so the name is decoded, stripped of its folder and shortened in the middle —
 *  the start and the extension are what identify a file. */
const DEFAULT_LENGTH = 28;
const ELLIPSIS = '…';

export function fileLabel(entry: string, maxLength = DEFAULT_LENGTH): string {
  let name = entry;
  try {
    name = decodeURIComponent(entry);
  } catch {
    // A stray percent that is not an escape: show the raw name.
  }

  name = name.slice(name.lastIndexOf('/') + 1);
  if (name.length <= maxLength) return name;

  const keepEnd = Math.max(6, Math.floor(maxLength / 3));
  const keepStart = maxLength - keepEnd - ELLIPSIS.length;
  return `${name.slice(0, keepStart)}${ELLIPSIS}${name.slice(-keepEnd)}`;
}
