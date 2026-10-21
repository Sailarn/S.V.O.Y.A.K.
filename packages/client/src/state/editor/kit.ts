import {
  PackParseError,
  PackTooNewError,
  serializeXml,
  type XmlDocument,
  ZipFormatError,
} from '@svoyak/siq/document';
import type { StoreApi } from 'zustand';
import { PermissionDeniedError } from '@/lib/editor/fileAccess';
import type { History } from '@/lib/editor/history';
import { isDirty } from '@/state/editor/packFiles';
import type { EditorError, EditorPack, EditorServices, EditorState } from '@/state/editor/types';

/** How long after the last edit its draft is kept, so typing isn't written on every key. */
export const DRAFT_DELAY_MS = 1_000;

/** A pack as it opens, before the store gives it what every open pack starts with. */
export type OpeningPack = Omit<
  EditorPack,
  'release' | 'removed' | 'selected' | 'reveal' | 'collapsedRounds'
>;

/** What every part of the store works through: its state, its services and the few moves
 *  they share. */
export interface StoreKit {
  services: EditorServices;
  set: StoreApi<EditorState>['setState'];
  get: () => EditorState;
  find(id: string): EditorPack | undefined;
  update(id: string, change: (pack: EditorPack) => Partial<EditorPack>): void;
  /** Keeps the pack's unsaved changes beside its copy, a moment after the last edit. */
  keepDraft(id: string): void;
  /** Stops keeping a closed pack's draft. */
  forgetDraft(id: string): void;
  changeHistory(id: string, change: (history: History<XmlDocument>) => History<XmlDocument>): void;
  addPack(pack: OpeningPack): void;
  /** Shows what went wrong. */
  fail(error: unknown): void;
}

function errorOf(error: unknown): EditorError {
  if (error instanceof PermissionDeniedError) return 'denied';
  if (error instanceof PackTooNewError) return 'tooNew';
  if (error instanceof PackParseError || error instanceof ZipFormatError) return 'notPack';
  return 'failed';
}

export function storeKit(
  services: EditorServices,
  set: StoreKit['set'],
  get: StoreKit['get'],
): StoreKit {
  const draftTimers = new Map<string, ReturnType<typeof setTimeout>>();
  const find = (id: string) => get().packs.find((pack) => pack.id === id);

  const update: StoreKit['update'] = (id, change) =>
    set((state) => ({
      packs: state.packs.map((pack) => (pack.id === id ? { ...pack, ...change(pack) } : pack)),
    }));

  const forgetDraft = (id: string) => {
    clearTimeout(draftTimers.get(id));
    draftTimers.delete(id);
  };

  const keepDraft = (id: string) => {
    forgetDraft(id);
    draftTimers.set(
      id,
      setTimeout(() => {
        draftTimers.delete(id);
        const pack = find(id);
        if (!pack) return;
        const keeping = isDirty(pack)
          ? pack.copy.saveDraft(serializeXml(pack.history.present))
          : pack.copy.clearDraft();
        void keeping.catch(() => undefined);
      }, DRAFT_DELAY_MS),
    );
  };

  return {
    services,
    set,
    get,
    find,
    update,
    keepDraft,
    forgetDraft,
    changeHistory: (id, change) => {
      update(id, (pack) => ({ history: change(pack.history) }));
      keepDraft(id);
    },
    addPack: (pack) =>
      set((state) => ({
        packs: [
          ...state.packs,
          {
            ...pack,
            removed: new Set(),
            selected: null,
            reveal: 0,
            collapsedRounds: new Set(),
            release: services.sessions.hold(pack.id),
          },
        ],
        activeId: pack.id,
      })),
    fail: (error) => set({ error: errorOf(error) }),
  };
}
