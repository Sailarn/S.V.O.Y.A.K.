import {
  answererPrice,
  type ModuleMedia,
  type OpenModule,
  type OpenQuestion,
  type RoomView,
  type ToModule,
} from '@svoyak/protocol';
import { folderFor } from '@svoyak/siq';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { detectLanguage } from '@/i18n/languages';
import type { BundleRead } from '@/lib/modules/bundle';
import { loadPackModule } from '@/lib/modules/packModule';
import type { TableScreen } from '@/lib/modules/tableTypes';
import { mediaUrl } from '@/net/packs';

/** What the game draws around the stage, from the open module as this screen sees it. */
export function moduleScreen(module: OpenModule): TableScreen {
  return {
    controls: module.controls,
    race: module.race,
    passedAll: module.passedAll ?? [],
    answers: module.answers ?? {},
    proposal: module.proposal,
    media: module.media ?? null,
    cue: module.cue ?? null,
  };
}

/** Where a module's media is: one of its own assets, or a file of the pack's `Audio/`. */
export function mediaSource(
  media: ModuleMedia,
  packId: string,
  assets: Record<string, string>,
): string | undefined {
  const { source } = media;
  return 'asset' in source
    ? assets[source.asset]
    : mediaUrl(packId, `${folderFor('audio')}/${source.file}`);
}

/** Tells the module's frame something, once it is there. */
export function postTo(frame: HTMLIFrameElement | null, message: ToModule): void {
  frame?.contentWindow?.postMessage(message, '*');
}

/** What the open cell plays for: its price on the board, or the bid or the cat's price its
 *  question type settled on (D-193). */
export function priceOf(room: RoomView, open: OpenQuestion): number {
  const game = room.game;
  const board =
    game?.rounds[game.roundIndex]?.themes[open.themeIndex]?.questions[open.questionIndex]?.price ??
    0;
  return answererPrice(open, board);
}

/** The pack's module `ref`, read and checked; null while it is read, or with no module. */
export function useModuleBundle(packId: string, ref: string | null): BundleRead | null {
  const [read, setRead] = useState<BundleRead | null>(null);
  useEffect(() => {
    setRead(null);
    if (!ref) return;
    let current = true;
    void loadPackModule(packId, ref).then((loaded) => {
      if (current) setRead(loaded);
    });
    return () => {
      current = false;
    };
  }, [packId, ref]);
  return read;
}

/** The name of the pack's module `ref` in this screen's language, once it is read — and the
 *  module read ahead of its stage. */
export function useModuleName(packId: string, ref: string | null): string | undefined {
  const { i18n } = useTranslation();
  const read = useModuleBundle(packId, ref);
  return read?.ok ? read.bundle.manifest.name[detectLanguage([i18n.language])] : undefined;
}
