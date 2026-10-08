import { type ItemPath, itemAt, type XmlDocument, type XmlElement } from '@svoyak/siq/document';
import { createContext, useContext } from 'react';

/** The pack being edited, and how to change it: every row reads and edits through this. */
export interface PackEditing {
  document: XmlDocument;
  change: (next: XmlDocument) => void;
  changeItem: (path: ItemPath, change: (item: XmlElement) => XmlElement) => void;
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
