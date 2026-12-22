# CLAUDE.md

The working guide for Claude Code, and for people, in this repo. This file holds the
essentials; the detailed conventions live in `.claude/guides/` and load with it.

## Project

**S.V.O.Y.A.K** — a team quiz in the SIGame format: a host reads questions, players race to
buzz in, scores move over several rounds. Web-first, self-hosted: one server process holds
every room, browsers join by link or PIN, with no account needed to play.

Monorepo, pnpm workspaces, TypeScript everywhere.

| Package | What it is |
|---|---|
| `packages/protocol` | The client ↔ server message contract (zod schemas + types). Imported by both sides. |
| `packages/server` | The one Node process: HTTP, WebSocket, storage, rooms. |
| `packages/client` | React 19 + Vite SPA. |
| `packages/siq` | The `.siq` pack reader and writer, and each round's media list. |
| `packages/admin` | The owner's dashboard, a separate build served at `/admin`. |
| `packages/e2e` | Playwright: a table of browsers (DesktopHost, DesktopPlayer, PhonePlayer, DesktopWatcher) against the real server and client, in English. Selectors come from `en.json`, never test-only markup. |

## Design docs are the source of truth

`docs/` holds the product design and the decision log. They are kept privately (gitignored),
so they exist only on the author's machine; code comments cite them as `D-xx`.

The committed docs are for everyone else: `README.md` for developers, `GUIDE.md` for players,
`handbook/` for how the system works and runs. They are in English only, and say what is true
now, in plain words, without `D-xx`. The app's own words quoted in them carry their
locale key: «Next» (`board.next`); `pnpm check:ci` checks the key exists and reads so. Players read the guide in their own language inside the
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
pnpm e2e             # Playwright: all in Chromium, @smoke and @phone also in WebKit; own ports (7788, 5174), temp data
pnpm e2e:visual      # the screenshot set, Mac only (--update-snapshots to take it again)
pnpm e2e:smoke       # the @smoke tests only
pnpm typecheck       # tsc in every package
pnpm check           # Biome lint + format, writes fixes
pnpm check:ci        # Biome, no writes, and docs' «Text» (`key`) quotes — must be clean before pushing
pnpm audit           # no known vulnerability in any dependency; CI checks it too
pnpm build           # production build
```

## Before considering work complete

1. `pnpm check:ci` — clean.
2. `pnpm typecheck` — clean.
3. `pnpm test` — all green.
4. A change on screen is looked at in a browser before it is called done (`pnpm dev`),
   in the desktop and the phone layout.
5. Clean code pass — run the `clean-functions`, `clean-names` and `clean-general` skills
   over new or modified files.
6. If the change touches something settled in `docs/`, update that doc in the same unit of
   work. Verify claims against the code before writing them.
7. Keep the committed docs true in the same unit of work: `README.md` (developers,
   settings), `GUIDE.md` (players, features), `handbook/architecture.md` (how it works) and
   `handbook/operations.md` (hosting, admin, capacity). A feature a player sees goes into
   `GUIDE.md` and the app's «How to play» (`guide.*` in the three locales); a new setting
   into the README's table; a new data source whose licence asks for credit
   (as DB-IP's does) into About's licence section (`about.licence`); a change to what the server keeps into its terms (`about.terms`).

## Rules that matter most

- **Never commit or push without explicit user instruction.** A push to `main` deploys.
- **Every string goes through i18next**, in `uk`, `ru` and `en` at once.
- **No `any`, no `!`, no `console.*`.** Biome blocks them.
- **Never cite `D-xx` / `Q-xx` at the user**; describe the thing in plain words.
- **The hosted server is read-only for AI.** Look at it (logs, health, Sentry) freely; change
  it only when the user says so. Tests and test agents never touch it; the one exception is
  the Live check workflow the owner set up (a daily private bot game and a look at the app).

## Guides

| Guide | Covers |
|---|---|
| `.claude/guides/client.md` | Routes, imports, strings, design tokens, layouts, icons, storage |
| `.claude/guides/code-and-tests.md` | Test layout and style, and what to avoid in any code |
| `.claude/guides/git-and-skills.md` | Commits, scripts, the task board, and which skill when |

@.claude/guides/client.md
@.claude/guides/code-and-tests.md
@.claude/guides/git-and-skills.md
