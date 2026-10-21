import { MODULE_API, type ModuleViewer, type ToModule } from '@svoyak/protocol';
import type { TableCell } from '@/lib/modules/tableTypes';

/** The views the brain last showed: the host's, everyone's, and each seat's own. */
export interface TableViews {
  host?: unknown;
  all?: unknown;
  seats?: Record<string, unknown>;
}

/** The view a copy draws: its seat's own, or everyone's; the host's for the host. */
export function viewOf(views: TableViews, viewer: ModuleViewer): unknown {
  if (viewer.role === 'host') return views.host ?? views.all;
  const own = viewer.seat === null ? undefined : views.seats?.[String(viewer.seat)];
  return own ?? views.all;
}

/** A copy's start: the cell as it may see it — the content and the saved state are the
 *  brain's alone, the view everyone else's. */
export function initFor(
  cell: TableCell,
  viewer: ModuleViewer,
  shown: { state: unknown; views: TableViews },
): ToModule {
  const { manifest: _manifest, content, ...open } = cell;
  const view = viewer.brain ? undefined : viewOf(shown.views, viewer);
  return {
    t: 'init',
    api: MODULE_API,
    me: viewer,
    ...open,
    ...(viewer.brain ? { content } : {}),
    ...(viewer.brain && shown.state !== undefined ? { saved: shown.state } : {}),
    ...(view === undefined ? {} : { view }),
  };
}
