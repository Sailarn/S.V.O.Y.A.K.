import type { IconName } from '@/components/core/Icon';

/** Every tool the host's menu offers. */
export type ToolId =
  | 'round'
  | 'picker'
  | 'board'
  | 'scores'
  | 'seats'
  | 'rules'
  | 'appeals'
  | 'mediaSound'
  | 'autoPause'
  | 'sounds'
  | 'share'
  | 'pack'
  | 'restart'
  | 'delete';

export type ToolSectionId = 'game' | 'settings' | 'room' | 'danger';

export interface ToolSection {
  id: ToolSectionId;
  tools: ToolId[];
}

/** The host's menu, top to bottom. The one place its layout lives: moving a tool to
 *  another section, or reordering one, is editing this list — the menu is expected to
 *  change as the game grows. A section with nothing in it is not shown. */
export const HOST_TOOLS: ToolSection[] = [
  { id: 'game', tools: ['round', 'picker', 'board', 'scores', 'seats'] },
  { id: 'settings', tools: ['rules', 'appeals', 'mediaSound', 'autoPause', 'sounds'] },
  { id: 'room', tools: ['share', 'pack'] },
  { id: 'danger', tools: ['restart', 'delete'] },
];

export const TOOL_ICONS: Record<ToolId, IconName> = {
  round: 'arrow-right',
  picker: 'hand',
  board: 'pencil',
  scores: 'coins',
  seats: 'users',
  rules: 'settings',
  appeals: 'gavel',
  mediaSound: 'volume-2',
  autoPause: 'wifi-off',
  sounds: 'volume-2',
  share: 'qr-code',
  pack: 'eye',
  restart: 'refresh-cw',
  delete: 'x',
};

/** Tools that change the game for everyone in a way that cannot be taken back, so they
 *  ask first (there is no undo). */
export const CONFIRMED_TOOLS: ReadonlySet<ToolId> = new Set(['restart', 'delete']);

/** Tools that open a view of their own inside the sheet rather than acting at once. */
export type ToolView = Extract<
  ToolId,
  'round' | 'picker' | 'seats' | 'rules' | 'appeals' | 'sounds' | 'share'
>;
const VIEW_TOOLS: ReadonlySet<ToolId> = new Set<ToolView>([
  'round',
  'picker',
  'seats',
  'rules',
  'appeals',
  'sounds',
  'share',
]);

export function opensView(id: ToolId): id is ToolView {
  return VIEW_TOOLS.has(id);
}
