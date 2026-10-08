import {
  type ItemPath,
  itemAt,
  type MediaItemKind,
  type XmlDocument,
  type XmlElement,
} from '@svoyak/siq/document';
import { createContext, useContext } from 'react';

/** The pack being edited, and how to change it: every row reads and edits through this. */
export interface PackEditing {
  document: XmlDocument;
  change: (next: XmlDocument) => void;
  changeItem: (path: ItemPath, change: (item: XmlElement) => XmlElement) => void;
  media: PackMedia;
  packId: string;
  /** The selected item, and the count of asks to bring it into view (D-121). */
  selected: ItemPath | null;
  reveal: number;
  select: (path: ItemPath | null) => void;
  /** A piece dragged from another pack, dropped after `target` here. */
  dropHere: (piece: DraggedPiece, target: ItemPath) => void;
}

/** What is being dragged: a round, theme or question of an open pack. */
export interface DraggedPiece {
  packId: string;
  path: ItemPath;
}

/** The piece being dragged right now. Kept here, not in the drag's data: a drop target is
 *  asked whether it takes the piece before the browser lets it read that data. */
let dragged: DraggedPiece | null = null;

export function startDragging(piece: DraggedPiece | null): void {
  dragged = piece;
}

export function draggedPiece(): DraggedPiece | null {
  return dragged;
}

export function samePath(first: ItemPath, second: ItemPath): boolean {
  return first.length === second.length && first.every((index, at) => index === second[at]);
}

/** Whether `path` lies inside `ancestor`. */
export function isWithin(path: ItemPath, ancestor: ItemPath): boolean {
  return path.length > ancestor.length && ancestor.every((index, at) => index === path[at]);
}

/** The pack's files, for the question editor (D-120). */
export interface PackMedia {
  /** Names of the pack's files of a kind. */
  names: (kind: MediaItemKind) => string[];
  /** A file's bytes, by its path in the pack; null when the pack hasn't got it. */
  file: (path: string) => Promise<Blob | null>;
  /** Puts a file from disk into the pack; the name to use, or null when it failed. */
  add: (kind: MediaItemKind, file: File) => Promise<string | null>;
}

export const PackContext = createContext<PackEditing | null>(null);

export function usePack(): PackEditing {
  const editing = useContext(PackContext);
  if (!editing) throw new Error('A tree row outside its pack.');
  return editing;
}

/** An item's properties are read from the tree each time: the tree is the one truth. */
export function useItem(path: ItemPath): XmlElement | undefined {
  const { document } = usePack();
  return itemAt(document, path);
}
