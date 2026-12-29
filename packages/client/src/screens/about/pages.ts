import type { DocPage } from '@/screens/about/docPage';

export const ABOUT_PAGE: DocPage = {
  id: 'about',
  sections: [
    { id: 'game', text: ['what', 'rules', 'specials', 'final'] },
    {
      id: 'origin',
      text: ['sigame', 'format', 'name', 'dots', 'adds'],
      points: ['server', 'host', 'modules'],
    },
    { id: 'terms', text: ['free', 'content', 'kept', 'errors', 'agree'] },
    { id: 'licence', text: ['mit', 'parts', 'geo'] },
  ],
};

export const GUIDE_PAGE: DocPage = {
  id: 'guide',
  sections: [
    { id: 'start', text: ['what', 'nothing'] },
    { id: 'steps', steps: ['create', 'join', 'begin', 'question', 'final'] },
    { id: 'play', points: ['kinds', 'media', 'modules', 'older'] },
    {
      id: 'table',
      points: [
        'seats',
        'fair',
        'pass',
        'typed',
        'fallingPrice',
        'appeals',
        'turns',
        'dropped',
        'copy',
        'chat',
        'again',
        'voice',
        'private',
      ],
    },
    { id: 'host', points: ['charge', 'fix', 'lookBack', 'ready', 'sounds', 'presets', 'share'] },
    { id: 'packs', text: ['editor'] },
    { id: 'good', points: ['games', 'languages', 'keys', 'privacy'] },
    { id: 'faq', points: ['pack', 'cities', 'sound', 'opens'] },
  ],
};
