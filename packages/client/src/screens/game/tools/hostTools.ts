import type { IconName } from '@/components/core/Icon';

/** Every tool the host's menu offers. */
export type ToolId = 'pause' | 'mediaSound' | 'invite' | 'pack' | 'delete';

export type ToolSectionId = 'game' | 'settings' | 'room' | 'danger';

export interface ToolSection {
  id: ToolSectionId;
  tools: ToolId[];
}

/** The host's menu, top to bottom. The one place its layout lives: moving a tool to
 *  another section, or reordering one, is editing this list — the menu is expected to
 *  change as the game grows. A section with nothing in it is not shown. */
export const HOST_TOOLS: ToolSection[] = [
  { id: 'game', tools: ['pause'] },
  { id: 'settings', tools: ['mediaSound'] },
  { id: 'room', tools: ['invite', 'pack'] },
  { id: 'danger', tools: ['delete'] },
];

export const TOOL_ICONS: Record<ToolId, IconName> = {
  pause: 'pause',
  mediaSound: 'volume-2',
  invite: 'user-plus',
  pack: 'eye',
  delete: 'x',
};

/** Tools that change the game for everyone in a way that cannot be taken back, so they
 *  ask first (there is no undo). */
export const CONFIRMED_TOOLS: ReadonlySet<ToolId> = new Set(['delete']);
