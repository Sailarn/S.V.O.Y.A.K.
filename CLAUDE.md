# CLAUDE.md

## Project

**S.V.O.Y.A.K** — a team quiz in the SIGame format: a host reads questions, players race to
buzz in, scores move over several rounds. Web-first, self-hosted: one server process holds
every room, browsers join by link or PIN with no accounts.

Monorepo, pnpm workspaces, TypeScript everywhere.

| Package | What it is |
|---|---|
| `packages/protocol` | The client ↔ server message contract (zod schemas + types). Imported by both sides. |
| `packages/server` | The one Node process: HTTP, WebSocket, storage, rooms. |
| `packages/client` | React 19 + Vite SPA. |
| `packages/e2e` | Playwright: a table of browsers (host, phones, TV) against the real server and client. Selectors come from `uk.json`, never test-only markup. |

`core`, `siq`, `sandbox` and `module-sdk` arrive with the game engine, pack import and
modules respectively.

## Design docs are the source of truth

`docs/` holds the product design and the decision log. They are kept privately (gitignored),
so they exist only on the author's machine; code comments cite them as `D-xx`.

The committed docs are for everyone else: `README.md` for developers, `GUIDE.md` for players,
`handbook/` for how the system works and runs. They are in English only, and say what is true
now, in plain words, without `D-xx`. Players read the guide in their own language inside the
app («How to play», «About»): text there is written in English first, then Ukrainian, then
Russian.

- **`docs/08-decisions.md` is authoritative.** Numbered `D-xx` entries with rationale and
  rejected alternatives. Never re-open one without being asked.
- `docs/07-open-questions.md` — `Q-xx`, what is not settled.
- `docs/design/design_handoff_svoyak/` — the design system: tokens, component contracts,
  screen references, Ukrainian copy. `HANDOFF.md` first, then `readme.md`.

**When a decision is reached in conversation, write it into `08-decisions.md` in the same
unit of work**, with its rejected alternatives. A decision left in chat gets re-litigated.

Never cite `D-xx` / `Q-xx` at the user in conversation — describe the thing in plain words.

## Commands

```
pnpm dev             # server (7777) + client (5173, --host for phones on the LAN)
pnpm test            # Vitest in every package
pnpm e2e             # Playwright, headless Chromium, own ports (7788, 5174) and temp data
pnpm typecheck       # tsc in every package
pnpm check           # Biome lint + format, writes fixes
pnpm check:ci        # Biome, no writes — must be clean before pushing
pnpm build           # production build
```

## Before considering work complete

1. `pnpm check:ci` — clean.
2. `pnpm typecheck` — clean.
3. `pnpm test` — all green.
4. **Never use the claude-in-chrome browser extension/tools on this project.** The user
   runs the app themselves and checks UI changes by hand — do not open, click, or
   screenshot the app for them. Describe what changed and let them look.
5. Clean code pass — run the `clean-functions`, `clean-names` and `clean-general` skills
   over new or modified files.
6. If the change touches something settled in `docs/`, update that doc in the same unit of
   work. Verify claims against the code before writing them.
7. Keep the committed docs true in the same unit of work: `README.md` (developers,
   settings), `GUIDE.md` (players, features), `handbook/architecture.md` (how it works) and
   `handbook/operations.md` (hosting, admin, capacity). A feature a player sees goes into
   `GUIDE.md` and the app's «How to play» (`guide.*` in the three locales); a new setting
   into the README's table; a new dependency into the «About» page's list of parts
   (`screens/about/pages.ts`); a change to what the server keeps into its terms (`about.terms`).

## Client conventions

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

## Testing

- Tests live next to the source: `thing.ts` → `thing.test.ts`.
- Arrange / Act / Assert with blank lines between sections, no comment headers.
- `describe` per unit, `it` per case.
- Assert on observable outcomes — returned values, call arguments — not internals.

## Things to avoid

- **No `any`**, **no `!` non-null assertions.** Fix the type at the source. Biome blocks both.
- **No `console.*`** outside the server's startup log. Biome blocks it.
- **No commented-out or dead code.** It belongs in git history.
- **No separator line comments** (`// ─────`). A plain `// Section name` if grouping helps.
- **No single-letter or abbreviated names.** `event` not `e`, `index` not `i` (except a
  classic `for` loop), `language` not `lng`. `t` for `useTranslation` is the idiom and is fine.
- **No inline styles for static values.** Inline `style` is only for values computed in JS.
- **Single import per source.** `import { type Account, useAccount } from '@/state/account'`,
  never a separate `import type` line from the same module.
- **No file past ~200 lines.** Split it by what each part does. Tests, fixtures and a
  file that says in its header why it must stay whole are the exceptions.
- **No string repeated as a type, a path or a key.** An address, an endpoint, a set of names
  used in more than one place is defined once — an `as const` object or array, its type
  derived from it — and imported everywhere else.
- **No versioning work before the v1 release** (D-38): no changelog, no migrations, no
  backward compatibility for the protocol, the event log or saved games.

## Git

- **Conventional commits**, in semantic-release's syntax: `feat(scope): …`, `fix(scope): …`,
  `refactor(scope): …`, `chore(scope): …`, `docs(scope): …`, `test(scope): …`. Scopes are
  package or area names: `client`, `server`, `protocol`, `repo`, `i18n`, `entry`, `profile`.
  Releases themselves start at v1 (D-38).
- One coherent unit per commit.
- **Never commit without explicit user instruction.**
- **Never push without explicit user instruction.**
- Remote: `git@github.com:Sailarn/S.V.O.Y.A.K..git`.

## Skills

| Situation | Skill |
|---|---|
| Starting a feature | `brainstorming` → `writing-plans` |
| Executing a plan | `subagent-driven-development` |
| Something broken | `systematic-debugging` |
| Writing new code | `test-driven-development` |
| Finishing up | `verification-before-completion` → `requesting-code-review` |
| UI work | `frontend-design` |
| Clean code review | `clean-functions`, `clean-names`, `clean-general` |
