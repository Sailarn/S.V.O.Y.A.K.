# S.V.O.Y.A.K.

[![CI](https://github.com/Sailarn/S.V.O.Y.A.K./actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Sailarn/S.V.O.Y.A.K./actions/workflows/ci.yml)

A team quiz in the SIGame format, played online in the browser. A host reads the questions,
players race to buzz in from their own computers or phones, wherever each of them is, and
scores move over several rounds; anyone else can watch on a screen of their own.
It plays SIGame's own `.siq` packs. Playing needs no account and nothing to install:
everyone joins by a link, a PIN or a QR code. The game is in Ukrainian, Russian and English.

- **Players:** what the game does and how to play it is in [`GUIDE.md`](GUIDE.md), and in
  the app itself - «How to play» (`menu.guide`) and «About» (`bar.about`), in all three languages.
- **Play it:** [svoyak-game.duckdns.org](https://svoyak-game.duckdns.org) - free, bring
  your own pack.
- **Developers:** this file, then [`handbook/architecture.md`](handbook/architecture.md)
  for how it works.
- **Testing:** [`handbook/qa/`](handbook/qa/test-plan.md) - the test plan, the test cases
  and the smoke checklist.
- **Hosting your own:** [`handbook/operations.md`](handbook/operations.md) - one machine with
  Docker, behind Caddy.

| The menu | The board, with the players' scores | A question, with how fast each pressed |
|---|---|---|
| ![The main menu: New game, Join with PIN, How to play, Pack editor](.github/screenshots/menu.jpg) | ![The board: six themes, prices left to play, four players' scores](.github/screenshots/table.jpg) | ![A question on the screen; two players pressed, 1.58 s and 1.65 s](.github/screenshots/question.jpg) |

## Why S.V.O.Y.A.K.

A fan-made quiz in the format of [SIGame](https://vladimirkhil.com/si/game) by Vladimir Khil.
You can play the same packs, in the browser, with nothing to install. It isn't affiliated
with SIGame.

The format comes from the American TV quiz *Jeopardy!*, which on Russian TV became
«Своя игра» (*Svoya Igra*, "Own Game"). SIGame is the computer version of it, with thousands
of packs made by players.

**The name.** *Svoyak* is what my friends and I call *Svoya Igra*. Spelled out, it stands for
**Special Verbal Operation - Yet Another Kviz**. Yes, a reference.

**The dotted letters** are a tribute to *S.T.A.L.K.E.R.: Shadow of Chernobyl*, my favourite
game from way back. Just because I can.

**What it adds:**

- **Its own server.** Games run on a server in the EU, and anyone can host their own copy.
- **The small things a host keeps missing.** Close a question on a wrong answer, so nobody
  wins a 50/50 just by naming the other half. Change a right, wrong or pass verdict
  afterwards, from the game's chat. Move players between seats, instead of everyone joining
  in the right order. And plenty more of the same kind.
- **Modules: small games inside a question cell.** Anyone can make their own, by hand or with
  an AI chat. See [Modules](#modules).

## Modules

A module is a new kind of question. It takes one cell of the board and runs a small game
there, while the buzzer, the answer field, the host's verdict and the scores stay the game's
own. Every screen runs its own copy in a sandbox; the host's copy decides.

**Ready-made:**

- [The Smartest](https://github.com/Sailarn/svoyak-module-speed-round) («Самий Умний»): one
  player answers as many questions as they can before the clock runs out, to the show's
  intro and music.
- [Guess the Song](https://github.com/Sailarn/svoyak-module-guess-song) («Вгадай мелодію»):
  a song plays for a second, then longer and longer, Heardle-style. The sooner you name it,
  the more it's worth.

**Making one:**

- **With an AI chat:** in the pack editor, open *Module test*, then *Make a module*, and copy
  the prompt. It holds the whole module spec. Paste it into any AI chat and describe your
  idea. Drop the folder it gives you onto *Module test*; if something fails, the page says
  what to paste back into the chat.
- **By hand:** start from the [module template](https://github.com/Sailarn/svoyak-module-template).
  Its README covers the files, the manifest and the rules: no network, nothing from outside
  the folder, 10 MB at most.

**Using one:** in the pack editor, *Add a module to the pack*, then put it in a cell. A pack
with modules is saved as `.svo`, which only S.V.O.Y.A.K. opens; *Save as .siq without
modules* makes a copy SIGame can play.

## Quick start

Requirements: Node 24 (`.nvmrc`) and pnpm 10. Optional: [ffmpeg](https://ffmpeg.org) on
the server's machine, for the pack editor to convert video and sound.

Every dependency is pinned to an exact version (`.npmrc` keeps `pnpm add` doing the same), so
an install today builds what was tested; updating one is a commit of its own. A version is
taken once it has been out for a week, not the day it ships: pnpm resolves nothing newer
(`minimumReleaseAge` in `pnpm-workspace.yaml`; a security fix younger than that is let in by
name in `minimumReleaseAgeExclude`). `pnpm audit` must report nothing, and CI
checks it on every push and once a week: a fix deeper in the tree than our own dependencies
is pinned in `pnpm.overrides` in the root
`package.json`, and dropped when the package that pulls it in catches up.

```sh
pnpm install
pnpm dev
```

`pnpm dev` starts the server on port 7777 and the web app on 5173, open to the local
network. Open `http://localhost:5173`, choose «New game» (`menu.newGame`), upload a `.siq` pack and create
the game; other devices on the same Wi-Fi join by the QR code or the PIN. No packs are included.
A test pack with every question type is built from `fixtures/test-pack` (`./build.sh`).

The admin dashboard runs on its own: `pnpm --filter @svoyak/admin dev` (port 5175). It
signs in with `SVOYAK_ADMIN_USER` and `SVOYAK_ADMIN_PASSWORD_HASH` set for the server (see
[Settings](#settings)).

**In Docker instead**, with nothing installed but Docker:
`docker compose -f compose.dev.yaml up --build` (`pnpm docker:dev`) starts the server, the
web app and the admin on the same ports, each reloading as you edit - the repository is
mounted, the dependencies are built for Linux in volumes of their own. The admin signs in as `dev` / `dev`; every setting
the development server runs with is stated in `compose.dev.yaml`. If edits don't reach the
containers, start it with `SVOYAK_DEV_POLLING=true`. `pnpm docker:dev:down` stops it (`-v`
also empties its rooms and dependencies).
Phones on the same Wi-Fi get a link and QR code they can open from `pnpm docker:dev`, which
hands the server this machine's address; inside its container the server sees only the
container's. With plain `docker compose`, set `SVOYAK_LAN_ADDRESSES` yourself, or open the
game by this machine's network address rather than `localhost`.

**Running it for real:** the `Dockerfile` builds the whole game - server, app, admin - as
one image, and `compose.yaml` runs it behind Caddy for HTTPS:

```sh
docker build -t svoyak:live .
echo 'DOMAIN=quiz.example.org' > .env      # the name that points at this machine
touch svoyak.env                           # settings and secrets, see Settings
docker compose up -d
```

The data folder is `./data` (`SVOYAK_DATA` moves it; it must belong to uid 1000, or set
`SVOYAK_USER` to its owner's `uid:gid`). It needs Compose 2.30 or newer, which reads the
settings file as written, `$` and all. How the hosted server runs it:
[`handbook/operations.md`](handbook/operations.md).

`pnpm play` runs a game night from a laptop instead: it builds the app and serves it on one
port, through a Tailscale Funnel (or the Wi-Fi only, with `--lan`). See `scripts/play.mjs`.

## The repository

A pnpm monorepo, TypeScript throughout.

| Package | What it is |
|---|---|
| `packages/protocol` | The client-server contract: every message as a zod schema, and the rules both sides share (scoring, question flow, the board) |
| `packages/siq` | The `.siq` pack reader and writer, with a legacy layer for older packs |
| `packages/server` | One Node process: HTTP, WebSocket, the game engine, storage, limits, metrics |
| `packages/client` | The players' app: React 19, Vite, Tailwind CSS v4, zustand, i18next. Installable as a PWA |
| `packages/admin` | The owner's dashboard, a separate build served at `/admin` |
| `packages/e2e` | Playwright: seats a whole game (a host, players, a watcher's screen) and plays through the real server and app |

Also: `Dockerfile`, `compose.yaml` (the game in public) and `compose.dev.yaml` (development in
containers), `deploy/` (server setup and release scripts), `.github/workflows/` (CI, deploy and release),
`scripts/play.mjs` (a game night from a laptop), `fixtures/` (test packs).

## How it works, in short

- **One process holds every room.** A room lives in memory as one object, changed by one
  message at a time, and is written to disk after every change; a restart reads the rooms
  back and pauses the games that were running.
- **The server is the referee.** Clients send intentions (pick, buzz, judge); the server
  checks each one against the room's state and broadcasts the result. Every message from a
  browser is validated against the protocol's schemas before anything acts on it.
- **Buzzing is fair across networks.** Each screen keeps an estimate of the server's clock,
  and a buzz carries the screen's own time of the press; the server clamps it and settles the
  race over a short window. Every press's time after the buttons opened is kept on the
  question, and each card shows its own.
- **Media is preloaded, the pack is not.** At each round's start every screen downloads the
  round's question pictures, sound and video from a shuffled list the room gives it, so a question
  plays at once and in step on every screen; the host drives a shared player. The pack's
  questions and answers open only for the browser that uploaded it, and an answer's own media
  loads only when the answer is revealed.
- **Nothing is kept for long.** A room goes a day after its last person leaves, a pack a day
  after the last room using it. No account needed, no player data beyond the game itself.

The full picture, with the reasons behind it: [`handbook/architecture.md`](handbook/architecture.md).

## Development

```sh
pnpm check       # Biome: lint and format, writing fixes
pnpm check:ci    # Biome, no writes, and the docs' quoted UI texts against their keys - must be clean before pushing
pnpm typecheck   # tsc in every package
pnpm test        # Vitest in every package
pnpm e2e         # Playwright: every test in Chromium, the smoke and phone tests in WebKit too
pnpm e2e:smoke   # the @smoke tests, about two minutes
pnpm e2e:visual  # the screenshot set, on a Mac (--update-snapshots after a change meant to show)
pnpm build       # production builds of the client and the admin
```

The conventions the code follows - strings through i18next in three languages, design
tokens instead of colours, no `any`, files kept short, constants instead of repeated
strings - are in [`CLAUDE.md`](CLAUDE.md), written for AI assistants and people alike.
Tests live next to their source (`thing.ts` → `thing.test.ts`); commits follow Conventional
Commits.

### Testing

- **Over 1,700 unit tests** (Vitest) and **94 end-to-end tests** (Playwright), where a host,
  two players (one on a phone layout) and a watcher play together in four browsers against
  the real server. Six of the seven smoke tests and four phone checks also run in WebKit,
  Safari's engine, and a small screenshot set of the desktop and phone layouts runs on a Mac.
- **100 written test cases** in seven areas, each naming its test, in [`handbook/qa/test-cases.md`](handbook/qa/test-cases.md).
- **Open bugs** are [issues labelled `bug`](https://github.com/Sailarn/S.V.O.Y.A.K./issues?q=label%3Abug),
  each pinned, where it can be automated, by a test that turns red the day it is fixed.
- How it all fits and how AI agents are used: the [test plan](handbook/qa/test-plan.md),
  with the [test cases](handbook/qa/test-cases.md) and the
  [smoke checklist](handbook/qa/smoke-checklist.md) beside it.

CI (lint, audit, typecheck, unit tests, e2e in three parts at once, and the image built and started) runs on every push
to `main` and every pull request into it. A push to `main` that passes CI deploys to the hosted server.

Releases are cut by [semantic-release](https://semantic-release.gitbook.io) once CI passes
on `main`: the commits since the last tag decide the version (`fix` a patch, `feat` a minor,
a `BREAKING CHANGE:` footer a major), and it makes the tag and a GitHub release with the notes.
It publishes nothing and commits nothing back; with nothing to release, it does nothing.
The deploy runs after it, so the app's first screen names the version just released.

## Settings

All optional, as environment variables for the server.

**Running**

| Variable | Default | What it does |
|---|---|---|
| `PORT` | `7777` | The server's port |
| `HOST` | `0.0.0.0` | The address it listens on |
| `SVOYAK_DATA_DIR` | `~/.svoyak` | Rooms, packs, sounds, logs, history |
| `SVOYAK_CLIENT_DIR` | - | A built players' app to serve |
| `SVOYAK_ADMIN_DIR` | - | A built admin to serve at `/admin` |
| `SVOYAK_PUBLIC_URL` | - | The address links and QR codes use, instead of this machine's |
| `SVOYAK_LAN_ADDRESSES` | - | This machine's addresses on its network, comma-separated, when the server runs in a container and sees only the container's; `pnpm docker:dev` sets it |
| `SVOYAK_TRUST_PROXY` | - | `1` behind a reverse proxy: the client's address is read from `X-Forwarded-For` |
| `SVOYAK_DIAGNOSTICS` | - | `1` keeps a per-room log of every screen's connection, round trips and media, every press of the buzzer and «Pass» (`board.buzz.pass`) with the button's state, every resync, each message a phone could not send, whether a phone's copy of the game matches the server's, every move with the clocks at that moment, and each step of a question's life, each line naming the person by a random id kept through reconnects and renames, their browser and their name at that moment, until a minute after the game ends; the admin reads it as a timeline and downloads it |
| `SVOYAK_RELEASE` | - | The release's name, for Sentry and the admin; the image sets it |
| `SVOYAK_FREEZE_LIMIT_SECONDS` | - | How long the server may hang before it ends itself, for whatever runs it to start it again. The image sets 30; off elsewhere, where nothing would, and a debugger's pause looks the same |

**The game**

| Variable | Default | What it does |
|---|---|---|
| `SVOYAK_AWAY_GRACE_SECONDS` | `30` | How long a dropped player has before the game pauses for them |
| `SVOYAK_PASS_GRACE_SECONDS` | `5` | How long a player may be out of the game (dropped, or in another app) during a question before it counts: back before halfway through the time to buzz, their button is locked for the false-start time; still away at halfway, they pass on that question for good |
| `SVOYAK_SEAT_HOLD_SECONDS` | `180` | How long a dropped player keeps their seat. After that it is free, with its score; a newcomer takes it, or one whose player is only away, when no unused seat is left |
| `SVOYAK_LINKS_PRIVATE` | - | `allow` lets a pack's links reach this machine and its local network; off, they reach only the open internet |
| `SVOYAK_ROOM_TTL_HOURS` | `24` | How long an empty room is kept |
| `SVOYAK_PACK_TTL_HOURS` | `24` | How long a pack no room uses is kept |

**Limits** (`0` switches one off)

| Variable | Default | What it limits |
|---|---|---|
| `SVOYAK_ROOMS_PER_HOUR` | `10` | Rooms one address opens an hour |
| `SVOYAK_UPLOADS_PER_HOUR` | `20` | Packs one address uploads an hour |
| `SVOYAK_SOUNDS_PER_HOUR` | `200` | Sounds one address uploads an hour |
| `SVOYAK_MEDIA_FETCHES_PER_HOUR` | `1000` | Links one address has the editor's helper download an hour |
| `SVOYAK_MEDIA_FETCH_MB_PER_HOUR` | `1024` | Megabytes those downloads come to an hour, per address |
| `SVOYAK_MEDIA_FETCH_MB_PER_DAY` | `20480` | Megabytes the helper downloads a day, for everyone together |
| `SVOYAK_CONVERTS_PER_HOUR` | `120` | Files one address has the helper convert an hour |
| `SVOYAK_MAX_ROOMS` | `200` | Rooms on the server at once |
| `SVOYAK_MIN_FREE_DISK_MB` | `3072` | Free disk kept in reserve; uploads stop below it |
| `SVOYAK_CONNECTIONS_PER_ADDRESS` | `40` | Connections from one address |
| `SVOYAK_MAX_CONNECTIONS` | `1000` | Connections in all |
| `SVOYAK_MESSAGES_PER_SECOND` | `30` | Messages one connection may send a second |

**The owner's side**

| Variable | Default | What it does |
|---|---|---|
| `SVOYAK_ADMIN_USER` | - | The admin's username |
| `SVOYAK_ADMIN_PASSWORD_HASH` | - | Its password, as an scrypt hash; without it nobody can sign in |
| `SVOYAK_ADMIN_LOGINS_PER_15_MIN` | `5` | Sign-in attempts per address |
| `SVOYAK_ADMIN_FAILURES_PER_HOUR` | `30` | Failed sign-ins from all addresses together |
| `SVOYAK_SENTRY_DSN` | - | Where the server's errors are reported |
| `SVOYAK_ENVIRONMENT` | `production` | The environment name the server's error reports are tagged with |
| `SVOYAK_FREE_TRAFFIC_GB` | `10240` | The host's free traffic a month, for the budget |
| `SVOYAK_TRAFFIC_PRICE_PER_GB` | `0.0085` | Its price past the free part, in USD |
| `SVOYAK_FREE_UNTIL` | - | When the free hosting ends (a date), shown in the admin |

To make a password hash, in `packages/server`:

```sh
node --import tsx -e "import('./src/admin/password.ts').then(m => console.log(m.hashPassword('…')))"
```

## Credits

- [SIGame](https://github.com/VladimirKhil/SI) by Vladimir Khil - the format, its question
  types and the rules this game follows, read from its source.
- IP geolocation by [DB-IP](https://db-ip.com), CC BY 4.0.
- Fonts: [Unbounded](https://fonts.google.com/specimen/Unbounded),
  [Onest](https://fonts.google.com/specimen/Onest) and
  [JetBrains Mono](https://www.jetbrains.com/lp/mono/), under the SIL Open Font License.
- [uqr](https://github.com/unjs/uqr) for QR codes, [fflate](https://github.com/101arrowz/fflate)
  for zips, [Recharts](https://recharts.org) for the admin's charts.

## Licence

MIT - see [`LICENSE`](LICENSE). A security problem is reported privately, as
[`SECURITY.md`](SECURITY.md) says.
