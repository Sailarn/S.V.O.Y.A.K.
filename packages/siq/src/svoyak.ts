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
