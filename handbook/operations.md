# Running S.V.O.Y.A.K. in public

How the hosted server is set up, deployed, watched and stopped, and how much it carries.
How the code works is in [`architecture.md`](architecture.md).

## The server

| | |
|---|---|
| Machine | Azure B2pts v2 — 2 Arm cores, 1 GB RAM (944 MB usable), 64 GB disk, Ubuntu 24.04, Sweden Central |
| Address | `https://svoyak.swedencentral.cloudapp.azure.com` |
| In front | Caddy: HTTPS (Let's Encrypt), compression, proxying to the game on `127.0.0.1:7780` |
| The game | `svoyak.service` (systemd), user `svoyak`, Node 24 running the server's TypeScript with `tsx` |
| Settings | `/etc/svoyak/env` (root:svoyak, 640) — every setting from the README, then `systemctl restart svoyak` |
| Data | `/var/lib/svoyak` — rooms, packs, sounds, logs, `metrics/history.sqlite`, `admin/sessions.sqlite`, `geo/places.sqlite`, `control.json` |
| Releases | `/opt/svoyak/releases/<date>-<time>-<commit>/`, the live one linked as `/opt/svoyak/current`; the last three kept |

Only ports 22, 80 and 443 are open; SSH takes keys only, and fail2ban watches it.
`deploy/provision.sh` sets a fresh Ubuntu machine up from nothing: swap, Node, ffmpeg, Caddy,
fail2ban, unattended upgrades, the users, the services and the settings file.

## Deploying

A push to `main` runs CI (lint, typecheck, unit tests, e2e). When it passes, the Deploy
workflow:

1. names the release `<date>-<time>-<commit>` — the same name the server, the players'
   screens and the admin report to Sentry;
2. builds the players' app and the admin, uploads their source maps to Sentry and deletes
   them, so the site never serves the source;
3. copies the release to the server and runs `deploy/release.sh` there: installs the
   server's dependencies, switches `current` to it, restarts, and checks it answers —
   putting the previous release back if it doesn't.

A restart pauses every running game and reconnects every screen; the hosts resume. **Deploy
when no game is on:** the admin shows it.

The GitHub secrets are `DEPLOY_HOST`, `DEPLOY_SSH_KEY`, `DEPLOY_KNOWN_HOSTS` and
`SENTRY_AUTH_TOKEN`.

## Watching it

**The admin** at `/admin` (username and password; 5 tries per address per 15 minutes, 30
failures an hour from all addresses):

- **Server:** open, «No new games» or «Pause everything», and the traffic brake.
- **Tiles:** games on air, people by role, traffic this month against the free part,
  memory, the server's delay, disk, errors.
- **Charts** for the last hour, day, week or month: people in games by role, games,
  traffic in and out, CPU and memory, the server's delay.
- **The chosen span:** rooms opened, games started and finished, average length and
  players, the packs played most, devices, countries and cities.
- **Games:** every game on the server with a close button, every game played, and one
  game's diagnostics — each screen's connection, round trips, media and what went wrong.
- **Connected now:** each open connection's address, place, device, game and role.
- **Hosting budget and limits**, the data folder on disk, **Months** (this month beside the
  last), CSV downloads of the history, and **SIGame's own numbers** beside ours.

**Errors** go to Sentry (project «svoyak»), tagged `app: server`, `client` or `admin` and with
the release, browser stacks mapped to the source.

**Logs:** `journalctl -u svoyak` for the game, `journalctl -u caddy` for the proxy.

## Stopping it

From the admin's «Server» panel:

- **No new games** — nobody opens a game or joins one they were not in; the games already
  on play to their end. Every open screen shows it at once.
- **Pause everything** — every running game paused, no media served, hosts held back until
  the server is opened again.
- **The traffic brake** goes to «No new games» by itself once this month's traffic passes
  its level (90 GB by default, against Azure's free 100 GB). It never opens the server
  again by itself.

The mode survives restarts. To stop the process itself: `sudo systemctl stop svoyak` —
games are paused and saved on the way down.

## Housekeeping on the server

- **Hourly:** empty rooms past a day, unused packs past a day, sounds and logs no room
  holds, history past 90 days.
- **Monthly** (`svoyak-geo.timer`, the 3rd at 04:00 UTC): the place table rebuilt from
  DB-IP's newest free file (~230 MB on disk, ~1.5 minutes on this machine).
- **Unattended upgrades** keep Ubuntu patched.

## What it costs

The machine, its disk and its public address are within Azure's free year for this
account (until 2027-10-20). Traffic out is free up to 100 GB a month and ~$0.087/GB past it —
and traffic is what a game costs: **one game of 12 screens on a 33 MB pack sent ~375 MB**,
almost all of it media every screen downloads. The admin projects the month and its cost.

## How much it carries

Measured on this machine with `packages/server/src/testing/loadGame.ts`: bots play whole
games — a host who reacts to every state, 8 players who buzz, stake and answer, 3 watchers —
against a second server on the same machine, over its own loopback (no traffic billed).
Bots move far faster than people do: a game that takes people ~45 minutes takes them ~2.5,
so these figures are a stress well beyond a real evening.

**Measured on 2026-10-21** (12 screens a game; the bots on the same 2 cores as the server):

| Games at once | Screens | Media | Server CPU (one core) | Server memory | Server delay, 99% | Round trip, 95% | Buzz settled, 95% |
|---|---|---|---|---|---|---|---|
| 10 | 120 | no | 19% | 201 MB | 2–4 ms | 5 ms | 258 ms |
| 25 | 300 | no | 45% | 263 MB | 3–5 ms | 18 ms | 271 ms |
| 50 | 600 | no | 81% | 334 MB | 7 ms | 89 ms | 316 ms |
| 10 | 120 | yes — 1.6 GB in 160 s | 29% | 229 MB | 7–8 ms | 125 ms | 291 ms |

A buzz is settled over a 250 ms window, so ~255 ms is the floor; the server added a few
milliseconds at 10 and 25 games, ~60 at 50 — where the bots and the server were fighting
for the same two cores. Nothing failed at any step: every game played to its end, every
file arrived.

**What that means at people's pace.** The bots picked ~20 questions a minute in every game;
people pick ~1.5 (≈70 questions in ~45 minutes) — about 13 times fewer moves, and the CPU a
game costs scales with its moves. Memory scales with screens: ~0.32 MB each over a resting
~150 MB.

| | This machine (1 GB) | A 4 GB VPS, one process |
|---|---|---|
| Screens at once | ~1,000 (the `SVOYAK_MAX_CONNECTIONS` cap; ~460 MB) | ~4,000+ |
| Games at once (12 screens) | **~80** | ~300+ |
| CPU at people's pace | ~10% of a core at 80 games | one core: ~600 games |
| What runs out first | memory, then traffic | the single Node process's core, near ~600 games |

**Traffic is the real limit on a metered host.** A 12-screen game on a 33 MB pack sends
~375 MB; Azure's free 100 GB is ~270 such games a month, and one busy evening of 80 games
is ~30 GB. A host with terabytes of included traffic removes that limit.

**Against SIGame:** about 7,000 games a day, ~220 at once on average and several hundred at
an evening peak. That is past one process: at that scale the rooms would be split across
several processes or machines by room, which the design allows (a room is self-contained),
but nothing here does yet.

**How to measure again** (on the server, nothing billed): start a second server on another
port with its own `SVOYAK_DATA_DIR` and the limits set to `0`, copy a pack to the machine, and
run `loadGame.ts http://127.0.0.1:<port> <pack.siq> 8 3 <games> [media|no-media]`. Its own
minute history (`<data>/metrics/history.sqlite`) records the CPU, memory and delay. Watch the
machine's free memory: the live server shares it.
