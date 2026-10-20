/** Every path in the app, named once. Screens navigate by these, never by a literal,
 *  so a path can change here and nowhere else. */
export const ROUTES = {
  entry: '/',
  profile: '/profile',
  settings: '/settings',
  newGame: '/new',
  /** The pack inspector, opened with a pack's id. */
  pack: '/pack/:packId',
  /** The pack editor (D-109). */
  editor: '/editor',
  /** «Тест модуля» (D-153): a module played as every role at once. */
  moduleTest: '/editor/module-test',
  join: '/join',
  /** A room, by its id. The link a host shares. */
  room: '/room/:roomId',
} as const;

export type Route = (typeof ROUTES)[keyof typeof ROUTES];

export function roomRoute(roomId: string): string {
  return ROUTES.room.replace(':roomId', roomId);
}

export function packRoute(packId: string): string {
  return ROUTES.pack.replace(':packId', packId);
}
