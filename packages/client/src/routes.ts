/** Every path in the app, named once. Screens navigate by these, never by a literal,
 *  so a path can change here and nowhere else. */
export const ROUTES = {
  entry: '/',
  profile: '/profile',
  settings: '/settings',
  newGame: '/new',
  /** The pack inspector, opened with a pack's id. */
  pack: '/pack/:packId',
  join: '/join',
} as const;

export type Route = (typeof ROUTES)[keyof typeof ROUTES];

export function packRoute(packId: string): string {
  return ROUTES.pack.replace(':packId', packId);
}
