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
