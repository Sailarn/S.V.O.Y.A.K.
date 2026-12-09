import type { DocPage, ThirdPartyPart } from '@/screens/about/docPage';

/** Everything the app and its server ship with, and the data the server uses, each with the
 *  licence it is given under. A new dependency is added here with it. */
const THIRD_PARTY_PARTS: readonly ThirdPartyPart[] = [
  { name: 'React, React DOM', licence: 'MIT', url: 'https://react.dev' },
  { name: 'React Router', licence: 'MIT', url: 'https://reactrouter.com' },
  { name: 'Zustand', licence: 'MIT', url: 'https://github.com/pmndrs/zustand' },
  { name: 'Zod', licence: 'MIT', url: 'https://zod.dev' },
  { name: 'i18next, react-i18next', licence: 'MIT', url: 'https://www.i18next.com' },
  { name: 'Lucide', licence: 'ISC', url: 'https://lucide.dev' },
  { name: 'Tailwind CSS', licence: 'MIT', url: 'https://tailwindcss.com' },
  { name: 'tailwind-merge', licence: 'MIT', url: 'https://github.com/dcastil/tailwind-merge' },
  { name: 'class-variance-authority', licence: 'Apache-2.0', url: 'https://cva.style' },
  { name: 'clsx', licence: 'MIT', url: 'https://github.com/lukeed/clsx' },
  { name: 'fflate', licence: 'MIT', url: 'https://github.com/101arrowz/fflate' },
  {
    name: 'fast-xml-parser',
    licence: 'MIT',
    url: 'https://github.com/NaturalIntelligence/fast-xml-parser',
  },
  { name: 'react-easy-crop', licence: 'MIT', url: 'https://github.com/ValentinH/react-easy-crop' },
  { name: 'uqr', licence: 'MIT', url: 'https://github.com/unjs/uqr' },
  { name: 'jsQR', licence: 'Apache-2.0', url: 'https://github.com/cozmo/jsQR' },
  { name: 'ws', licence: 'MIT', url: 'https://github.com/websockets/ws' },
  {
    name: 'yauzl-promise, yazl',
    licence: 'MIT',
    url: 'https://github.com/overlookmotel/yauzl-promise',
  },
  { name: 'Sentry SDK', licence: 'MIT', url: 'https://github.com/getsentry/sentry-javascript' },
  { name: 'Node.js', licence: 'MIT', url: 'https://nodejs.org' },
  { name: 'tsx', licence: 'MIT', url: 'https://tsx.is' },
  { name: 'Recharts', licence: 'MIT', url: 'https://recharts.org' },
  { name: 'Onest, Unbounded, JetBrains Mono', licence: 'OFL-1.1', url: 'https://fontsource.org' },
  { name: 'IP to City Lite, DB-IP', licence: 'CC BY 4.0', url: 'https://db-ip.com' },
];

export const ABOUT_PAGE: DocPage = {
  id: 'about',
  sections: [
    { id: 'game', text: ['what', 'rules', 'specials', 'final'] },
    { id: 'origin', text: ['sigame'] },
    { id: 'terms', text: ['free', 'content', 'kept', 'errors', 'agree'] },
    { id: 'licence', text: ['mit', 'parts'], parts: THIRD_PARTY_PARTS },
  ],
};

export const GUIDE_PAGE: DocPage = {
  id: 'guide',
  sections: [
    { id: 'start', text: ['what', 'nothing'] },
    { id: 'steps', steps: ['create', 'join', 'begin', 'question', 'final'] },
    { id: 'play', points: ['kinds', 'media', 'older'] },
    {
      id: 'table',
      points: ['seats', 'fair', 'pass', 'typed', 'appeals', 'turns', 'dropped', 'voice', 'private'],
    },
    { id: 'host', points: ['charge', 'fix', 'lookBack', 'ready', 'sounds', 'presets', 'share'] },
    { id: 'packs', text: ['editor'] },
    { id: 'good', points: ['games', 'languages', 'keys', 'privacy'] },
    { id: 'faq', points: ['pack', 'cities', 'sound', 'opens'] },
  ],
};
