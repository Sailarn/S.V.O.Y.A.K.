import {
  type ItemPath,
  insertItem,
  itemAt,
  kindOfPath,
  landingIndex,
  mediaPath,
  relocateItem,
  removeItem,
  usedMediaIn,
  withRenamedMedia,
} from '@svoyak/siq/document';
import { pasteTarget } from '@/lib/editor/placement';
import type { StoreKit } from '@/state/editor/kit';
import { mediaFile } from '@/state/editor/packFiles';
import type { EditorPack, EditorState, Piece } from '@/state/editor/types';

type PieceActions = Pick<
  EditorState,
  'selectItem' | 'revealItem' | 'toggleRound' | 'copy' | 'paste' | 'moveTo'
>;

function withoutRound(rounds: ReadonlySet<number>, round: number | undefined): ReadonlySet<number> {
  if (round === undefined || !rounds.has(round)) return rounds;
  return new Set([...rounds].filter((each) => each !== round));
}

/** The piece at `path`, with the files it uses. */
async function pieceOf(pack: EditorPack, path: ItemPath): Promise<Piece | null> {
  const item = itemAt(pack.history.present, path);
  if (!item || path.length === 0) return null;
  const files = new Map<string, Blob>();
  for (const file of usedMediaIn(item)) {
    const bytes = await mediaFile(pack, file);
    if (bytes) files.set(file, bytes);
  }
  return { depth: path.length, item, files };
}

/** Selecting rounds, themes and questions, and carrying them: copied, pasted, dragged. */
export function pieceActions(kit: StoreKit): PieceActions {
  const { set, get, find, update } = kit;

  /** A piece dragged inside its own pack: one edit, no files to carry (D-125). */
  const moveWithin = (pack: EditorPack, path: ItemPath, target: ItemPath | null) => {
    const document = pack.history.present;
    const place = pasteTarget(document, path.length, target);
    if (!place) return;
    const moved = relocateItem(document, path, place.parent, place.index);
    if (moved === document) return;
    get().edit(pack.id, moved);
    get().revealItem(pack.id, [...place.parent, landingIndex(path, place.parent, place.index)]);
  };

  /** Lands a piece in a pack where `at` says, its files added the usual way and its
   *  references following any new name. False when it has no place there. */
  const placeInto = async (id: string, piece: Piece, at: ItemPath | null): Promise<boolean> => {
    const target = find(id);
    const place = target && pasteTarget(target.history.present, piece.depth, at);
    if (!place) return false;
    const renames = new Map<string, string>();
    for (const [path, bytes] of piece.files) {
      const kind = kindOfPath(path);
      if (!kind) continue;
      const name = path.slice(path.indexOf('/') + 1);
      const given = await get().addMedia(id, kind, new File([bytes], name));
      if (given === null) return false;
      if (mediaPath(kind, given) !== path) renames.set(path, mediaPath(kind, given));
    }
    const current = find(id);
    if (!current) return false;
    const item = withRenamedMedia(structuredClone(piece.item), renames);
    get().edit(id, insertItem(current.history.present, place.parent, place.index, item));
    get().revealItem(id, [...place.parent, place.index]);
    return true;
  };

  return {
    selectItem: (id, path) => update(id, () => ({ selected: path })),

    revealItem: (id, path) =>
      update(id, (pack) => ({
        selected: path,
        reveal: pack.reveal + 1,
        collapsedRounds: withoutRound(pack.collapsedRounds, path[0]),
      })),

    toggleRound: (id, round) =>
      update(id, (pack) => ({
        collapsedRounds: pack.collapsedRounds.has(round)
          ? withoutRound(pack.collapsedRounds, round)
          : new Set([...pack.collapsedRounds, round]),
      })),

    copy: async (id) => {
      const pack = find(id);
      const path = pack?.selected;
      if (!pack || !path) return;
      const piece = await pieceOf(pack, path);
      if (piece) set({ clipboard: piece });
    },

    paste: async (id) => {
      const piece = get().clipboard;
      if (piece) await placeInto(id, piece, find(id)?.selected ?? null);
    },

    moveTo: async (fromId, path, toId, target) => {
      const source = find(fromId);
      if (!source) return;
      if (fromId === toId) {
        moveWithin(source, path, target);
        return;
      }
      const piece = await pieceOf(source, path);
      if (!piece || !(await placeInto(toId, piece, target))) return;
      const current = find(fromId);
      if (current) get().edit(fromId, removeItem(current.history.present, path));
    },
  };
}
