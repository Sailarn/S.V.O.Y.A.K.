import type { BoardRound, RoomView } from '@svoyak/protocol';
import { folderFor, type Pack, type Question } from '@svoyak/siq';
import { useEffect, useRef } from 'react';
import { forgetOtherPacks, keepMedia } from '@/lib/offline/mediaCache';
import { fetchPack, mediaUrl, packEntryOf } from '@/net/packs';

/** A cell of the round's board. */
interface Cell {
  themeIndex: number;
  questionIndex: number;
}

/** One pack file a round shows, and every cell that shows it. */
export interface RoundFile {
  url: string;
  cells: Cell[];
}

/** What a pack's audio file is called: a module's content names its song by the file. */
const AUDIO_FILE = /\.(mp3|m4a|aac|ogg|oga|opus|wav|flac|weba)$/i;

/** The pack's audio files a module cell's content names — the song of a `pack-audio` field —
 *  so a module's music is on each screen before its cell opens, as a question's is. */
function moduleSongs(question: Question): string[] {
  const content = question.module?.content;
  if (typeof content !== 'object' || content === null) return [];
  return Object.values(content)
    .filter((value): value is string => typeof value === 'string' && AUDIO_FILE.test(value))
    .map((name) => `${folderFor('audio')}/${name}`);
}

/** Every pack file a round shows — prompts, lettered options, answers and a module cell's
 *  songs — once each, in the board's order. */
export function roundFiles(pack: Pack, packId: string, roundIndex: number): RoundFile[] {
  const files = new Map<string, RoundFile>();
  pack.rounds[roundIndex]?.themes.forEach((theme, themeIndex) => {
    theme.questions.forEach((question, questionIndex) => {
      const items = [
        ...question.prompt,
        ...(question.options ?? []).flatMap((option) => option.content),
        ...question.answerContent,
      ];
      const entries = [...items.map(packEntryOf), ...moduleSongs(question)];
      for (const entry of entries) {
        if (entry === null) continue;
        const url = mediaUrl(packId, entry);
        const file = files.get(url) ?? { url, cells: [] };
        file.cells.push({ themeIndex, questionIndex });
        files.set(url, file);
      }
    });
  });
  return [...files.values()];
}

/** Whether every cell that shows a file has been played: nothing is left to load it for. */
export function spent(round: BoardRound | undefined, cells: Cell[]): boolean {
  return cells.every(
    (cell) => round?.themes[cell.themeIndex]?.questions[cell.questionIndex]?.played ?? true,
  );
}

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
 *  never all preload; through the gate before each, so nothing new starts while a question
 *  is on; and a file whose questions were all played meanwhile is skipped. A file that
 *  fails is left for its question to load the normal way. Says how far it has got after
 *  every file (D-134). */
export async function preloadFiles(run: {
  files: RoundFile[];
  warm: (url: string) => Promise<void>;
  isSpent: (cells: Cell[]) => boolean;
  gate: Gate;
  signal: AbortSignal;
  onProgress: (count: PreloadCount) => void;
}): Promise<void> {
  const count: PreloadCount = { done: 0, total: run.files.length, failed: 0 };
  if (count.total === 0) run.onProgress({ ...count });
  for (const file of run.files) {
    await run.gate.passed(run.signal);
    if (run.signal.aborted) return;
    if (!run.isSpent(file.cells)) {
      const loaded = await run.warm(file.url).then(
        () => true,
        () => false,
      );
      if (run.signal.aborted) return;
      if (!loaded) count.failed += 1;
    }
    count.done += 1;
    run.onProgress({ ...count });
  }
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

/** Keeps a file on the device for the service worker to play it from (D-180). Where it
 *  can't, downloads it into the browser's cache and throws the bytes away — the media route
 *  is served `immutable`, so the question's own `<img>`/`<video>` may find it there later,
 *  though a browser's video player does not always look (Safari's never does). */
async function warm(url: string, signal: AbortSignal): Promise<void> {
  if (await keepMedia(url, signal)) return;
  const response = await fetch(url, { signal });
  // A refusal or a missing file is a file not loaded, as much as a dropped connection is.
  if (!response.ok) throw new Error(String(response.status));
  await response.body?.pipeTo(new WritableStream(), { signal });
}

/** How often a screen tells the room how far it has got, in percent (D-134). */
const REPORT_STEP = 10;

/** Loads the current round's media while the board is up, so a question opens without a
 *  loading pause (D-29, D-59, D-133): only the questions still to play, one file at a time,
 *  nothing new started while a question is on — then its buzzes and its own media have the
 *  connection. Says how far it has got every tenth, and at the end (D-134). Then the next
 *  round's, the same way and unannounced, so a round starts with its media already here
 *  instead of loading its first questions live. Starts over when the round changes;
 *  nothing waits on it, and a file it never reached still loads the normal way when its
 *  question opens. */
export function usePreloadRound(
  room: RoomView,
  onProgress: (report: { roundIndex: number; percent: number; failed: number }) => void,
): void {
  const game = room.game;
  const packId = game ? room.packId : null;
  const roundIndex = game?.roundIndex ?? null;
  const roundRef = useRef<BoardRound | undefined>(undefined);
  roundRef.current = roundIndex === null ? undefined : game?.rounds[roundIndex];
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

    void forgetOtherPacks(packId)
      .catch(() => undefined)
      .then(() => packFor(packId))
      .then(async (pack) => {
        const run = { warm: (url: string) => warm(url, signal), gate: gate.current, signal };
        await preloadFiles({
          ...run,
          files: roundFiles(pack, packId, roundIndex),
          isSpent: (cells) => spent(roundRef.current, cells),
          onProgress: report,
        });
        await preloadFiles({
          ...run,
          files: roundFiles(pack, packId, roundIndex + 1),
          // Nothing of a round not begun has been played.
          isSpent: () => false,
          onProgress: () => undefined,
        });
      })
      .catch(() => undefined);

    return () => controller.abort();
  }, [packId, roundIndex]);
}
