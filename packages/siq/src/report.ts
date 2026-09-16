import { isMediaKind, type MediaResolution, resolveMedia } from './media.ts';
import { type ContentItem, everyQuestion, type MediaKind, type Pack } from './model.ts';

/** SIGame's own quality limits (`SIPackages/Models/Quality.cs`). They are warnings and
 *  never rejections: a pack that breaks them still plays, it just takes longer to reach
 *  everyone's device. */
export const SIZE_LIMITS: Record<MediaKind, number> = {
  image: 1024 * 1024,
  audio: 5 * 1024 * 1024,
  video: 10 * 1024 * 1024,
  html: 10 * 1024 * 1024,
};

export interface ExternalMedia {
  kind: MediaKind;
  url: string;
}

export interface OversizeMedia {
  kind: MediaKind;
  entry: string;
  bytes: number;
  limit: number;
}

/** A link that was downloaded into the pack, and one that refused to come. */
export interface FetchedLink {
  url: string;
  entry: string;
}

export interface FailedLink {
  url: string;
  reason: string;
}

export interface ImportReport {
  /** Referenced by a question, absent from the archive. The host can still play the
   *  question; they just won't have the file. */
  missing: { kind: MediaKind; path: string }[];
  /** In the archive, used by nothing. */
  unused: string[];
  /** Media that lives on somebody else's server. It may load for one player and not
   *  another, so the host is told before the game rather than during it. */
  external: ExternalMedia[];
  /** Over SIGame's limits: a warning about how long it takes to reach players. */
  oversize: OversizeMedia[];
  /** Links pulled into the pack during import, so the game never depends on them (D-46). */
  fetched: FetchedLink[];
  /** Links that would not download. They stay links, and may still work for some players. */
  failed: FailedLink[];
}

function everyItem(pack: Pack): ContentItem[] {
  const items: ContentItem[] = [];
  for (const question of everyQuestion(pack)) {
    items.push(...question.prompt, ...question.answerContent);
    for (const option of question.options ?? []) items.push(...option.content);
  }
  return items;
}

/** Media the pack points at on the open internet, each URL once. */
export function externalMedia(pack: Pack): ExternalMedia[] {
  const seen = new Set<string>();
  const external: ExternalMedia[] = [];
  for (const item of everyItem(pack)) {
    if (item.source !== 'url' || !isMediaKind(item.kind) || item.value === '') continue;
    if (seen.has(item.value)) continue;
    seen.add(item.value);
    external.push({ kind: item.kind, url: item.value });
  }
  return external;
}

function oversizeMedia(resolution: MediaResolution, sizes: ReadonlyMap<string, number>) {
  const oversize: OversizeMedia[] = [];
  for (const { reference, entry } of resolution.resolved) {
    const bytes = sizes.get(entry);
    const limit = SIZE_LIMITS[reference.kind];
    if (bytes !== undefined && bytes > limit) {
      oversize.push({ kind: reference.kind, entry, bytes, limit });
    }
  }
  return oversize;
}

/** Everything worth telling the host before they start. Nothing here blocks a pack. */
export function buildReport(
  pack: Pack,
  entries: readonly string[],
  sizes: ReadonlyMap<string, number> = new Map(),
): ImportReport {
  const resolution = resolveMedia(pack, entries);
  return {
    missing: resolution.missing.map((reference) => ({
      kind: reference.kind,
      path: reference.path,
    })),
    unused: resolution.unused,
    external: externalMedia(pack),
    oversize: oversizeMedia(resolution, sizes),
    fetched: [],
    failed: [],
  };
}

/** A report worth showing at all: anything else is a clean pack. */
export function hasWarnings(report: ImportReport): boolean {
  return (
    report.missing.length > 0 ||
    report.external.length > 0 ||
    report.oversize.length > 0 ||
    report.failed.length > 0 ||
    report.unused.length > 0
  );
}
