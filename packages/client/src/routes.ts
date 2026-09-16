/** Every path in the app, named once. Screens navigate by these, never by a literal,
 *  so a path can change here and nowhere else. */
export const ROUTES = {
  entry: '/',
  profile: '/profile',
  settings: '/settings',
  newGame: '/new',
  join: '/join',
} as const;

export type Route = (typeof ROUTES)[keyof typeof ROUTES];
