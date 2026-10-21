import { create, type StoreApi, type UseBoundStore } from 'zustand';
import { pickPacks, pickSaveTarget, writePack } from '@/lib/editor/fileAccess';
import { handleMemory } from '@/lib/editor/handleMemory';
import { sessionLocks } from '@/lib/editor/sessionLocks';
import { changeActions } from '@/state/editor/changes';
import { storeKit } from '@/state/editor/kit';
import { pieceActions } from '@/state/editor/pieces';
import { saveActions } from '@/state/editor/saving';
import { tabActions } from '@/state/editor/tabs';
import type { EditorServices, EditorState } from '@/state/editor/types';

export { canRedo, canUndo } from '@/lib/editor/history';
export { DRAFT_DELAY_MS } from '@/state/editor/kit';
export {
  isDirty,
  mediaFile,
  mediaNames,
  packFiles,
  packModule,
  packModules,
} from '@/state/editor/packFiles';
export type {
  AddedFile,
  DraftOffer,
  EditorError,
  EditorPack,
  EditorServices,
  EditorState,
  Piece,
} from '@/state/editor/types';

export function createEditorStore(services: EditorServices): UseBoundStore<StoreApi<EditorState>> {
  return create<EditorState>((set, get) => {
    const kit = storeKit(services, set, get);
    return {
      packs: [],
      activeId: null,
      drafts: [],
      error: null,
      busy: false,
      clipboard: null,
      ...tabActions(kit),
      ...pieceActions(kit),
      ...changeActions(kit),
      ...saveActions(kit),
      dismissError: () => set({ error: null }),
    };
  });
}

const browserServices: EditorServices = {
  pickPacks,
  pickSaveTarget,
  writePack,
  storage: () => navigator.storage.getDirectory(),
  handles: handleMemory,
  sessions: sessionLocks,
};

/** The editor's store, on the browser's real files and storage. */
export const useEditor = createEditorStore(browserServices);
