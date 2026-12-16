# Client conventions

- **Never hardcode a route.** Import from `@/routes`. Screens navigate with
  `navigate(ROUTES.x)`.
- **Never write a relative import.** `@/` maps to `packages/client/src`.
- **Every string goes through i18next**, and lands in `uk`, `ru` and `en` at the same time
  (D-37). A key missing from any language fails the test.
- **Design tokens, not raw colours.** The handoff's tokens are Tailwind's theme: use
  `bg-surface-2`, `text-fg-muted`, `border-line`. Tailwind's own palette is switched off, so
  a colour that isn't in the design does not exist. Alpha tints use the arbitrary form
  (`bg-[#F2445C14]`) exactly as the handoff specifies them.
- **Desktop and phone are two layouts, not breakpoints.** The `desk:` and `phone:` variants
  key off the class on the screen root. No media queries, no stretched single layout.
- **Icons come from `@/components/core/Icon`,** which wraps Lucide with a named list. Add a
  glyph to that list rather than importing Lucide directly or hand-writing SVG.
- **Storage can always throw.** Every `localStorage` access is wrapped and the app works
  with none (private mode). Same for anything in the browser that a viewer can deny.
