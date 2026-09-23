import type { Pack } from '@svoyak/siq';
import { useEffect } from 'react';
import { fetchPack, mediaUrl, packEntryOf } from '@/net/packs';

/** Files warmed at once. Enough to keep the LAN busy without starving the question that is
 *  on screen right now of its own bandwidth. */
const PARALLEL_DOWNLOADS = 2;

/** Every pack file a round shows — prompts, lettered options and answers — once each. */
export function roundMediaUrls(pack: Pack, packId: string, roundIndex: number): string[] {
  const questions = pack.rounds[roundIndex]?.themes.flatMap((theme) => theme.questions) ?? [];
  const items = questions.flatMap((question) => [
    ...question.prompt,
    ...(question.options ?? []).flatMap((option) => option.content),
    ...question.answerContent,
  ]);
  const entries = items.map(packEntryOf).filter((entry): entry is string => entry !== null);
  return [...new Set(entries)].map((entry) => mediaUrl(packId, entry));
}

const packs = new Map<string, Promise<Pack>>();

function packFor(packId: string): Promise<Pack> {
  const known = packs.get(packId);
  if (known) return known;
  const loading = fetchPack(packId);
  // A pack that failed to load is asked for again next time rather than remembered as gone.
  loading.catch(() => packs.delete(packId));
  packs.set(packId, loading);
  return loading;
}

/** Downloads a file into the browser's cache and throws the bytes away — the media route
 *  is served `immutable`, so the question's own `<img>`/`<video>` finds it there later. */
async function warm(url: string, signal: AbortSignal): Promise<void> {
  const response = await fetch(url, { signal });
  await response.body?.pipeTo(new WritableStream(), { signal });
}

async function warmAll(urls: string[], signal: AbortSignal): Promise<void> {
  const queue = [...urls];
  const worker = async () => {
    for (let url = queue.shift(); url !== undefined && !signal.aborted; url = queue.shift()) {
      // A file that fails to warm is simply fetched again when its question needs it.
      await warm(url, signal).catch(() => undefined);
    }
  };
  await Promise.all(Array.from({ length: PARALLEL_DOWNLOADS }, worker));
}

/** Loads the current round's media before its questions are opened, then the next round's,
 *  in the background (D-29, D-59) — so a question opens without a loading pause. Starts
 *  over whenever the round changes; nothing waits on it, and a file it never reached still
 *  loads the normal way when its question opens. */
export function usePreloadRound(packId: string | null, roundIndex: number | null): void {
  useEffect(() => {
    if (packId === null || roundIndex === null) return;
    const controller = new AbortController();

    void packFor(packId)
      .then((pack) =>
        warmAll(
          [
            ...roundMediaUrls(pack, packId, roundIndex),
            ...roundMediaUrls(pack, packId, roundIndex + 1),
          ],
          controller.signal,
        ),
      )
      .catch(() => undefined);

    return () => controller.abort();
  }, [packId, roundIndex]);
}
