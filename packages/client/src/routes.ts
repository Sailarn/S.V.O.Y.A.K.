/** Every path in the app, named once. Screens navigate by these, never by a literal,
 *  so a path can change here and nowhere else. */
export const ROUTES = {
  entry: '/',
  profile: '/profile',
  settings: '/settings',
  about: '/about',
  /** How to play. */
  guide: '/guide',
  newGame: '/new',
  /** The pack inspector, opened with a pack's id. */
  pack: '/pack/:packId',
  /** The pack editor (D-109). */
  editor: '/editor',
  /** «Тест модуля» (D-153): a module played as every role at once. */
  moduleTest: '/editor/module-test',
  /** The media editor (D-186): a pack's sound or video cut, muted, cropped. */
  mediaEditor: '/editor/media',
  join: '/join',
  /** Every game this browser was in (D-243). */
  myGames: '/games',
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

/** The room a scanned or pasted game link opens, or null for a link that is not one. The
 *  host's part is not checked: a game's code may carry the address the server is reached at
 *  from elsewhere (D-99), not this page's own. */
export function roomIdOfLink(text: string): string | null {
  let path: string;
  try {
    path = new URL(text.trim()).pathname;
  } catch {
    return null;
  }
  const [, roomId] =
    new RegExp(`^${ROUTES.room.replace(':roomId', '([^/]+)')}/?$`).exec(path) ?? [];
  return roomId ? decodeURIComponent(roomId) : null;
}
