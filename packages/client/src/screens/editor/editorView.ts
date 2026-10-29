import { useState } from 'react';

/** The editor's two views of a pack: SIQuester's tree, and the board's tiles. */
export const EDITOR_VIEWS = { tree: 'tree', tiles: 'tiles' } as const;
export type EditorView = (typeof EDITOR_VIEWS)[keyof typeof EDITOR_VIEWS];

const VIEW_KEY = 'svoyak.editorView';

/** The editor's view, tiles first, as this device last left it (D-124). Storage can be
 *  refused: then it is tiles each time. */
export function useRememberedView(): [EditorView, (view: EditorView) => void] {
  const [view, setView] = useState<EditorView>(() => {
    try {
      const kept = window.localStorage.getItem(VIEW_KEY);
      return kept === EDITOR_VIEWS.tree ? EDITOR_VIEWS.tree : EDITOR_VIEWS.tiles;
    } catch {
      return EDITOR_VIEWS.tiles;
    }
  });
  const remember = (next: EditorView) => {
    setView(next);
    try {
      window.localStorage.setItem(VIEW_KEY, next);
    } catch {
      // Not kept past this page; the view still changes.
    }
  };
  return [view, remember];
}
