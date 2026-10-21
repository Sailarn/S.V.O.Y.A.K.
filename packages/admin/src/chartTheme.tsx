import type { ReactNode } from 'react';
import { CartesianGrid, XAxis } from 'recharts';

/** The charts' look, from the theme's own colours (styles.css), so a chart and the tiles
 *  beside it never drift apart. */
export const COLOR = {
  muted: 'var(--color-muted)',
  line: 'var(--color-line)',
  panel: 'var(--color-panel)',
  amber: 'var(--color-amber)',
  onair: 'var(--color-onair)',
  good: 'var(--color-good)',
  warn: 'var(--color-warn)',
  cyan: 'var(--color-cyan)',
  violet: 'var(--color-violet)',
} as const;

/** How see-through an area's fill is under its line. */
export const FILL_OPACITY = 0.18;

export const AXIS = { stroke: COLOR.muted, fontSize: 11, fontFamily: 'JetBrains Mono Variable' };

export const TOOLTIP = {
  contentStyle: { background: COLOR.panel, border: `1px solid ${COLOR.line}`, borderRadius: 8 },
  labelStyle: { color: COLOR.muted },
};

export function Frame({ children }: { children: ReactNode }) {
  return <div className="h-44">{children}</div>;
}

export function grid() {
  return <CartesianGrid stroke={COLOR.line} strokeDasharray="2 4" vertical={false} />;
}

export function timeAxis() {
  return <XAxis dataKey="label" {...AXIS} minTickGap={24} />;
}
