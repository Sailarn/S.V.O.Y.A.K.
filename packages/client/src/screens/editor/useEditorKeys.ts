import { useEffect } from 'react';
import { useEditor } from '@/state/editor';

function isTextField(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    (target instanceof HTMLElement && target.isContentEditable)
  );
}

/** A field commits when it loses focus, so saving takes focus off it first. */
function commitTyping(): void {
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
}

/** SIQuester's keys: Ctrl/Cmd+O open, +S save, +Shift+S save as, +C and +V copy and paste a
 *  piece, +Z undo, +Shift+Z and +Y redo. Undo and redo inside a text field are the field's own (D-113). */
export function useEditorKeys(): void {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey)) return;
      const editor = useEditor.getState();
      const active = editor.activeId;
      const key = event.key.toLowerCase();

      if (key === 'o') {
        event.preventDefault();
        void editor.open();
      } else if (key === 's' && active) {
        event.preventDefault();
        commitTyping();
        void (event.shiftKey ? editor.saveAs(active) : editor.save(active));
      } else if (!isTextField(event.target) && active && (key === 'c' || key === 'v')) {
        // A piece of the pack, not text: the editor's own clipboard (D-121).
        event.preventDefault();
        void (key === 'c' ? editor.copy(active) : editor.paste(active));
      } else if (!isTextField(event.target) && active && (key === 'z' || key === 'y')) {
        event.preventDefault();
        if (key === 'y' || event.shiftKey) editor.redo(active);
        else editor.undo(active);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
}
