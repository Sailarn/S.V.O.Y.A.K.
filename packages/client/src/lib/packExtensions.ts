/** A pack's file extensions: SIGame's, and ours that carry modules (D-153). */
export const PACK_EXTENSIONS = { siq: '.siq', svo: '.svo' } as const;
export type PackExtension = (typeof PACK_EXTENSIONS)[keyof typeof PACK_EXTENSIONS];

/** Every pack file a picker takes. */
export const PACK_FILE_EXTENSIONS: PackExtension[] = Object.values(PACK_EXTENSIONS);
