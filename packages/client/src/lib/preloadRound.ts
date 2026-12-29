import type { RoomView } from '@svoyak/protocol';
import { useEffect, useRef } from 'react';
import { forgetOtherPacks, keepMedia } from '@/lib/offline/mediaCache';
import { connection } from '@/net/connection';
import { fetchRoundMedia, mediaUrl } from '@/net/packs';
import { acceptedOnly } from '@/net/serverRefusal';
import { createLoader } from '@/net/throughDrops';

/** Lets the preload start its next file, or holds it until opened again. */
export interface Gate {
  set: (open: boolean) => void;
  /** Resolves at once while open, or the moment it opens — or the run is called off. */
  passed: (signal: AbortSignal) => Promise<void>;
}

export function createGate(): Gate {
  let open = true;
  let waiting: (() => void)[] = [];
  return {
    set: (next) => {
      open = next;
      if (!open) return;
      for (const release of waiting) release();
      waiting = [];
    },
    passed: (signal) =>
      // A signal already called off never fires its `abort` again: nothing to wait for.
      open || signal.aborted
        ? Promise.resolve()
        : new Promise((resolve) => {
            waiting.push(resolve);
            signal.addEventListener('abort', () => resolve(), { once: true });
          }),
  };
}

/** How far a round's preload has got: files got past (loaded or no longer needed), of how
 *  many, and how many of those would not load. */
export interface PreloadCount {
  done: number;
  total: number;
  failed: number;
}

/** The share of a round's files got past, in whole percent; a round with none is loaded. */
export function percentOf(count: PreloadCount): number {
  return count.total === 0 ? 100 : Math.floor((count.done * 100) / count.total);
}

/** Loads a round's files one after another (D-133): one at a time, so the connection is
 *  never all preload; and through the gate before each, so nothing new starts while a
 *  question is on. A file `warm` fails to load is left for its question to load the normal
 *  way. Says how far it has got after every file (D-134). */
export async function preloadFiles(run: {
  urls: string[];
  warm: (url: string) => Promise<void>;
  gate: Gate;
  signal: AbortSignal;
  onProgress: (count: PreloadCount) => void;
}): Promise<void> {
  const count: PreloadCount = { done: 0, total: run.urls.length, failed: 0 };
  if (count.total === 0) run.onProgress({ ...count });
  for (const url of run.urls) {
    await run.gate.passed(run.signal);
    if (run.signal.aborted) return;
    const loaded = await run.warm(url).then(
      () => true,
      () => false,
    );
    if (run.signal.aborted) return;
    if (!loaded) count.failed += 1;
    count.done += 1;
    run.onProgress({ ...count });
  }
}

/** Keeps a file on the device for the service worker to play it from (D-180). Where it
 *  can't, downloads it into the browser's cache and throws the bytes away — the media route
 *  is served `immutable`, so the question's own `<img>`/`<video>` may find it there later,
 *  though a browser's video player does not always look (Safari's never does). */
async function warm(url: string, signal: AbortSignal): Promise<void> {
  if (await keepMedia(url, signal)) return;
  const response = acceptedOnly(await fetch(url, { signal }));
  await response.body?.pipeTo(new WritableStream(), { signal });
}

/** How often a screen tells the room how far it has got, in percent (D-134). */
const REPORT_STEP = 10;

/** Loads the current round's media while the board is up, so a question opens without a
 *  loading pause (D-29, D-59, D-133): the files of the questions still to play, as the room
 *  lists them — shuffled, never the pack itself, so no screen holds a question's words or
 *  answer before it is shown (D-213, D-214: an answer's media loads at its reveal) — one file at a time,
 *  nothing new started while a question is on — then its buzzes and its own media have the
 *  connection. Says how far it has got every tenth, and at the end (D-134). Then the next
 *  round's, the same way and unannounced, so a round starts with its media already here
 *  instead of loading its first questions live. A network that drops is waited for, and the
 *  file it cut off asked again (`createLoader`). Starts over when the round changes;
 *  nothing waits on it, and a file it never reached still loads the normal way when its
 *  question opens. */
export function usePreloadRound(
  room: RoomView,
  onProgress: (report: { roundIndex: number; percent: number; failed: number }) => void,
): void {
  const game = room.game;
  const { roomId } = room;
  const packId = game ? room.packId : null;
  const roundIndex = game?.roundIndex ?? null;
  const reportRef = useRef(onProgress);
  reportRef.current = onProgress;
  const gate = useRef(createGate());
  const questionOn = game?.open != null;

  useEffect(() => {
    gate.current.set(!questionOn);
  }, [questionOn]);

  useEffect(() => {
    if (packId === null || roundIndex === null) return;
    const controller = new AbortController();
    const { signal } = controller;
    let reported = -1;
    const report = (count: PreloadCount) => {
      const percent = percentOf(count);
      const step = percent === 100 ? 100 : percent - (percent % REPORT_STEP);
      if (step === reported) return;
      reported = step;
      reportRef.current({ roundIndex, percent: step, failed: count.failed });
    };

    const load = createLoader({
      connection,
      signal,
      ready: () => gate.current.passed(signal),
    });
    const urlsOf = async (round: number) =>
      (await load(() => fetchRoundMedia(roomId, round))).map((entry) => mediaUrl(packId, entry));
    void forgetOtherPacks(packId)
      .catch(() => undefined)
      .then(async () => {
        const run = {
          warm: (url: string) => load(() => warm(url, signal)),
          gate: gate.current,
          signal,
        };
        await preloadFiles({ ...run, urls: await urlsOf(roundIndex), onProgress: report });
        await preloadFiles({
          ...run,
          urls: await urlsOf(roundIndex + 1),
          onProgress: () => undefined,
        });
      })
      .catch(() => undefined);

    return () => controller.abort();
  }, [roomId, packId, roundIndex]);
}
