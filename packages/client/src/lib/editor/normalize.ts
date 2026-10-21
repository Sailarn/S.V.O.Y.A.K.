import type { MediaItemKind, NormalizationNeed, XmlDocument } from '@svoyak/siq/document';
import type { MediaHelper } from '@/lib/editor/mediaHelper';
import { stepFor } from '@/lib/editor/normalizeSteps';

/** What normalizing reaches out to: the server's helper, the browser's picture shrinking,
 *  and the open pack's files (D-122). */
export interface NormalizeServices {
  helper: MediaHelper;
  /** ffmpeg is on the server. */
  canConvert: boolean;
  shrink(file: Blob, path: string): Promise<ShrunkPicture | null>;
  file(path: string): Promise<Blob | null>;
  /** Puts a file into the pack; the name it goes by, or null when it couldn't. */
  add(kind: MediaItemKind, file: File): Promise<string | null>;
}

/** A picture made smaller, and the extension it now has: a PNG with nothing see-through
 *  comes back as a JPEG. */
export interface ShrunkPicture {
  picture: Blob;
  extension: string;
}

export type StepOutcome = 'done' | 'unchanged' | 'skipped' | 'failed';

export interface NormalizeStep {
  need: NormalizationNeed;
  outcome: StepOutcome;
  /** Why it failed or was skipped; '' otherwise. */
  reason: string;
  /** How much smaller the pack got by this step (negative when bigger: a downloaded link). */
  savedBytes: number;
}

/** A finished run: the one edit to make, files to leave out on saving, and the report. */
export interface NormalizeResult {
  document: XmlDocument;
  removed: string[];
  steps: NormalizeStep[];
}

function reasonOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Normalizes a pack need by need (D-112, D-122). A failure is reported and the rest goes on;
 *  the whole result is one edit for the caller to make. Null when cancelled: nothing
 *  changes, and files added on the way are simply never saved (D-120). */
export async function runNormalize(
  document: XmlDocument,
  needs: readonly NormalizationNeed[],
  services: NormalizeServices,
  progress: (done: number, total: number) => void,
  signal: AbortSignal,
): Promise<NormalizeResult | null> {
  let current = document;
  const removed: string[] = [];
  const steps: NormalizeStep[] = [];
  progress(0, needs.length);
  for (const need of needs) {
    if (signal.aborted) return null;
    try {
      const change = await stepFor(current, need, services, signal);
      current = change.document;
      if (change.removed) removed.push(change.removed);
      steps.push({
        need,
        outcome: change.outcome,
        reason: change.reason,
        savedBytes: change.savedBytes,
      });
    } catch (error) {
      if (signal.aborted) return null;
      steps.push({ need, outcome: 'failed', reason: reasonOf(error), savedBytes: 0 });
    }
    progress(steps.length, needs.length);
  }
  return signal.aborted ? null : { document: current, removed, steps };
}
