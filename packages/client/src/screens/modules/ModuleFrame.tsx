import type { ModuleViewer } from '@svoyak/protocol';
import { useLayoutEffect, useRef } from 'react';
import { cn } from '@/lib/cn';
import type { LocalTable } from '@/lib/modules/localTable';

/** One copy of the module in its own sandboxed frame (§10): no same origin, so no cookies,
 *  storage or page of the game's; the bridge is its only way out. Every copy keeps running
 *  while another is looked at — the brain above all. */
export function ModuleFrame({
  id,
  title,
  viewer,
  page,
  table,
  shown,
  loads,
}: {
  id: string;
  title: string;
  viewer: ModuleViewer;
  page: string;
  table: LocalTable;
  shown: boolean;
  /** Bumped to reload this copy. */
  loads: number;
}) {
  const frame = useRef<HTMLIFrameElement>(null);

  // Before the frame can say anything: it says it is ready only once.
  useLayoutEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source === frame.current?.contentWindow) table.receive(id, event.data);
    };
    window.addEventListener('message', onMessage);
    table.connect(id, viewer, (message) => frame.current?.contentWindow?.postMessage(message, '*'));
    return () => {
      window.removeEventListener('message', onMessage);
      table.disconnect(id);
    };
  }, [id, viewer, table]);

  return (
    <iframe
      key={loads}
      ref={frame}
      title={title}
      sandbox="allow-scripts"
      srcDoc={page}
      className={cn('absolute inset-0 h-full w-full border-0', !shown && 'invisible')}
    />
  );
}
