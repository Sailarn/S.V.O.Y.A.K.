// The look the game hands every module (docs/03-modules.md §7): the game's own tokens, read
// off the page as they stand — the room's colour, light or dark — under `--sv-*` names, and a
// small kit of the game's components as plain classes. Using the kit is less work than drawing
// one's own, so a module looks like the game unless it means not to. The game's font files
// can't reach the frame (its policy loads nothing), so the font names fall back to the
// system's own.

/** The page's tokens a module may use, by the name it knows them under. */
const TOKENS: Record<string, string> = {
  room: '--color-room',
  sunken: '--color-sunken',
  'surface-1': '--color-surface-1',
  'surface-2': '--color-surface-2',
  'surface-3': '--color-surface-3',
  fg: '--color-fg',
  'fg-secondary': '--color-fg-secondary',
  'fg-muted': '--color-fg-muted',
  'on-accent': '--color-on-accent',
  line: '--color-line',
  'line-strong': '--color-line-strong',
  accent: '--color-accent',
  'green-300': '--color-green-300',
  'red-300': '--color-red-300',
  'font-ui': '--font-ui',
  'font-display': '--font-display',
  'font-mono': '--font-mono',
  'radius-md': '--radius-md',
};

/** The kit (§7): the game's button, field, card and timer as classes. */
const KIT = `
body { margin: 0; background: transparent; color: var(--sv-fg); font-family: var(--sv-font-ui); }
.sv-button { min-height: 44px; padding: 0 16px; border: 1px solid var(--sv-line); border-radius: var(--sv-radius-md);
  background: var(--sv-surface-3); color: var(--sv-fg); font: 600 16px var(--sv-font-ui); cursor: pointer; }
.sv-button:hover { border-color: var(--sv-line-strong); }
.sv-button.sv-primary { background: var(--sv-accent); color: var(--sv-on-accent); border-color: transparent; }
.sv-input { min-height: 44px; padding: 0 12px; border: 1px solid var(--sv-line); border-radius: var(--sv-radius-md);
  background: var(--sv-sunken); color: var(--sv-fg); font: 16px var(--sv-font-ui); }
.sv-card { padding: 12px; border: 1px solid var(--sv-line); border-radius: var(--sv-radius-md); background: var(--sv-surface-2); }
.sv-timer { font: 700 28px var(--sv-font-mono); }
`;

/** The CSS a module's frame gets, from the page's own computed tokens. */
export function frameTheme(computed: (property: string) => string): string {
  const declarations = Object.entries(TOKENS)
    .map(([name, property]) => {
      const value = computed(property).trim();
      return value === '' ? '' : `--sv-${name}: ${value};`;
    })
    .filter(Boolean)
    .join(' ');
  // The frame takes the page's own colour scheme: a frame that differs from its page gets an
  // opaque backdrop from the browser — white, under a dark game.
  const scheme = computed('color-scheme').trim() || 'normal';
  return `:root { ${declarations} }\n:root { color-scheme: ${scheme}; }${KIT}`;
}

/** The theme as the page stands right now. The page's colour scheme comes from its
 *  `<meta name="color-scheme">`, which its computed style doesn't show. */
export function currentFrameTheme(): string {
  const style = getComputedStyle(document.documentElement);
  const scheme = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]')?.content;
  return frameTheme((property) =>
    property === 'color-scheme' && scheme ? scheme : style.getPropertyValue(property),
  );
}
