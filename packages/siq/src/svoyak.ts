/** SVOYAK's own additions to a pack, in a namespace of their own so SIGame skips them
 *  (D-128). The prefix is fixed: the reader looks for it as written. */
export const SVOYAK_PREFIX = 'svoyak';
export const SVOYAK_NAMESPACE = 'https://github.com/Sailarn/S.V.O.Y.A.K.';

/** On a theme: `sequential` — its questions open one after another, in the pack's order. */
export const THEME_ORDER_ATTRIBUTE = `${SVOYAK_PREFIX}:order`;
export const SEQUENTIAL_ORDER = 'sequential';

/** On a theme: a line put before any of its questions that has only media, read as the
 *  host's line (D-129). */
export const THEME_QUESTION_ATTRIBUTE = `${SVOYAK_PREFIX}:question`;

/** On a question: the module that plays it, as `<id>@<version>` (D-153) — a module cell. */
export const MODULE_ATTRIBUTE = `${SVOYAK_PREFIX}:module`;
/** Inside a module cell: the cell's content and settings, as JSON (D-153). */
export const MODULE_CONTENT_ELEMENT = `${SVOYAK_PREFIX}:content`;
export const MODULE_SETTINGS_ELEMENT = `${SVOYAK_PREFIX}:settings`;

/** Where a pack keeps a module's files: `modules/<id>@<version>/` (D-153). */
export function moduleFolder(ref: string): string {
  return `modules/${ref}/`;
}

/** A module's reference, `<id>@<version>`, taken apart; null for anything else. */
export function parseModuleRef(ref: string): { id: string; version: string } | null {
  const match = /^([a-z][a-z0-9-]*)@(\d+\.\d+\.\d+)$/.exec(ref.trim());
  return match?.[1] && match[2] ? { id: match[1], version: match[2] } : null;
}
