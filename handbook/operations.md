# Running S.V.O.Y.A.K. in public

How the hosted server is set up, deployed, watched and stopped, and how much it carries.
The machine and the address below are today's; another of either is a few steps (see
«Moving to another machine» and «Growing»).
How the code works is in [`architecture.md`](architecture.md).

## The server

| | |
|---|---|
| Machine | Oracle Cloud Always Free, VM.Standard.A1.Flex - 2 Arm cores, 12 GB RAM, 100 GB disk, Ubuntu 24.04, Frankfurt |
| Address | Today `https://svoyak-game.duckdns.org`, a free DuckDNS name pointed at the machine's public IP. A domain of its own is that name pointed at the machine, `DOMAIN` in `/opt/svoyak/.env` and `PUBLIC_URL` in the Deploy workflow; Caddy fetches its certificate by itself |
| How it runs | Docker: `compose.yaml` from the repo, installed at `/opt/svoyak` with its `.env` (the domain, the data folder, the settings file, the data's owner) |
| In front | The `caddy` container: HTTPS (Let's Encrypt), compression, proxying to the game; certificates in the `svoyak_caddy-data` volume |
| The game | The `svoyak` container: the image built from the repo's `Dockerfile` - Node 24 running the server's TypeScript with `tsx`, ffmpeg, the built app and admin. Read-only, no privileges, as the `svoyak` user; also on `127.0.0.1:7780` for the admin's sign-in by tunnel and load tests |
| Settings | `/etc/svoyak/env` (root:svoyak, 640) - every setting from the README, then `docker compose up -d` in `/opt/svoyak` |
| Data | `/var/lib/svoyak`, mounted as `/data` - rooms, packs, sounds, logs, `metrics/history.sqlite`, `admin/sessions.sqlite`, `geo/places.sqlite`, `control.json`, `pack-key.secret` (makes the keys that open a pack for its uploader; delete it and those keys stop working); `tmp/` for converting media |
| Releases | Images `svoyak:<date>-<time>-<commit>`, the running one also tagged `svoyak:live`; the last three kept |

Only ports 22, 80 and 443 are open, in both Oracle's security list and the machine's own
`iptables` (Oracle's Ubuntu image refuses everything else; the rules are saved with
`netfilter-persistent`); SSH takes keys only, and fail2ban watches it.
`deploy/provision.sh` sets a fresh Ubuntu machine up from nothing: swap, Docker (Ubuntu's own
packages, so unattended upgrades patch it), fail2ban, the users, the settings file, the
compose file and the Caddyfile, the release script and the monthly place-table timer. It is
run again, from a checkout, whenever `compose.yaml` or `deploy/` change - a release can't
change them, and says so when its own copies differ from the machine's.

**Moving to another machine** is that script and two folders: run it there, copy
`/var/lib/svoyak` and `/etc/svoyak/env` over, point the name at it, and deploy (or
`docker load` an image and tag it `svoyak:live`). Another kind of machine is the `PLATFORM`
line in the Deploy workflow; another host without Ubuntu needs only Docker and
`compose.yaml` (see the README).

## Deploying

A push to `main` runs CI (lint, audit, typecheck, unit tests, e2e, and the image built and started). When it passes, the Release
workflow cuts a version if the commits call for one (a tag and a GitHub release, by
semantic-release), then runs the Deploy workflow - even if the release failed. Deploy:

1. names the release `<date>-<time>-<commit>` - the same name the server, the players'
   screens and the admin report to Sentry - and reads the version off the last tag, which
   the app shows in the corner of its first screen (`v2.0.0 · 487f617`);
2. builds the image for Arm (the runner is x86: the apps are built natively, only the
   server's runtime under emulation), uploading the apps' source maps to Sentry and leaving
   them out of the image, so the site never serves the source;
3. streams the image over SSH into the machine's Docker. The deploy key can do nothing but
   run `svoyak-release` (`deploy/release.sh`) with a release name: it loads the image, tags
   it `svoyak:live`, recreates the game's container and checks it answers - putting the
   previous image back if it doesn't.

No registry is involved: GitHub's private storage is 500 MB, and the machine would need a
token to pull.

A restart pauses every running game and reconnects every screen; the hosts resume. **Deploy
when no game is on:** the admin shows it.

The GitHub secrets are `DEPLOY_HOST`, `DEPLOY_SSH_KEY`, `DEPLOY_KNOWN_HOSTS`,
`SENTRY_AUTH_TOKEN` and `SENTRY_DSN` (where the screens report errors; without it they report
none).

## Watching it

**The admin** at `/admin` (username and password; 5 tries per address per 15 minutes, 30
failures an hour from all addresses):

- **Server:** open, «No new games» or «Pause everything», and the traffic brake.
- **Tiles:** games on air, people by role, traffic this month against the free part,
  memory, the server's delay, disk, errors.
- **Every number and chart says what it is** on hovering it (a ⓘ by a block's label).
- **Charts** for the last hour, day, week or month: people in games by role, games,
  traffic in and out, CPU and memory, the server's delay.
- **The chosen span:** rooms opened, games started and finished, average length and
  players, the packs played most, devices, countries and cities.
- **Games:** every game on the server with a close button, every game played (with how long
  it ran, how much of that was play, and how long it stood paused by the host or on its own),
  and one
  game's diagnostics - each screen's connection, round trips, media and what went wrong -
  and its whole log as a timeline: every move with the clocks' time left, each step of a
  question, every clock started, stopped or run out, narrowed by kind, with a download link.
- **Connected now:** each open connection's address, place, device, game and role.
- **Hosting budget and limits**, the data folder on disk, **Months** (this month beside the
  last), CSV downloads of the history, and **SIGame's own numbers** beside ours.

**The Live check** (GitHub Actions, `live-check.yml`) runs daily at 05:00 UTC and after
each deploy, and by hand: bots play one whole game of the short pack in a private room named
«Live check» (two players, one watcher, no media), then Playwright opens the app on a desk and
a phone (`pnpm e2e:live`, `SVOYAK_LIVE_URL` for another address). A red run is the first sign
the deploy broke a game. Its rooms count in the admin's numbers like any game, under that name.
GitHub stops a schedule after 60 days without a commit; a push or a run by hand starts it again.

**Errors** go to Sentry (project «svoyak»), tagged `app: server`, `client` or `admin` and with
the release, browser stacks mapped to the source.

**Logs:** in `/opt/svoyak`, `sudo docker compose logs svoyak` for the game, `… logs caddy`
for the proxy (20 MB × 5 kept for each).

**By hand,** in `/opt/svoyak`: `sudo docker compose ps`, `sudo docker compose restart svoyak`.
To go back a release: `sudo docker tag svoyak:<older> svoyak:live && sudo docker compose up -d`.

## Stopping it

From the admin's «Server» panel:

- **No new games** - nobody opens a game or joins one they were not in; the games already
  on play to their end. Every open screen shows it at once.
- **Pause everything** - every running game paused, no media served, hosts held back until
  the server is opened again.
- **The traffic brake** goes to «No new games» by itself once this month's traffic passes
  its level (9,000 GB by default, against Oracle's free 10 TB). It never opens the server
  again by itself.

The mode survives restarts. To stop the game itself: `sudo docker compose stop svoyak` in
`/opt/svoyak` - games are paused and saved on the way down (the container gets 25 s).

## Housekeeping on the server

- **Hourly:** empty rooms past a day, unused packs past a day, sounds and logs no room
  holds, history past 90 days.
- **Monthly** (`svoyak-geo.timer`, the 3rd at 04:00 UTC): the place table rebuilt from
  DB-IP's newest free file, inside the game's container (~230 MB on disk, ~1.5 minutes on
  this machine).
- **Unattended upgrades** keep Ubuntu patched.

## What it costs

Nothing. The machine, its disk, its public address and 10 TB of traffic out a month are
Oracle Cloud's Always Free allowance (2 Arm cores and 12 GB, 200 GB of disk), with no end
date. The account must be pay-as-you-go: on a free-only account Oracle reclaims a machine that
stays idle for a week (under 20% CPU, network and memory), which a quiet game server is; a $1 budget
(`svoyak-1usd`) emails on any real spend. Past 10 TB traffic is ~$0.0085/GB -
and traffic is what a game costs: **one game of 12 screens on a 33 MB pack sent ~375 MB**,
almost all of it media every screen downloads. The admin projects the month and its cost.

## How much it carries

Measured on the earlier Azure machine (2 Arm cores, **1 GB RAM**), not on today's Oracle
one, with `packages/server/src/testing/loadGame.ts`: bots play whole games - a host who reacts to every state, 8 players who buzz, stake and answer, 3 watchers -
against a second server on the same machine, over its own loopback (no traffic billed).
Bots move far faster than people do: a game that takes people ~45 minutes takes them ~2.5,
so these figures are a stress well beyond a real evening.

**Measured on 2026-10-21** (12 screens a game; the bots on the same 2 cores as the server):

| Games at once | Screens | Media | Server CPU (one core) | Server memory | Server delay, 99% | Round trip, 95% | Buzz settled, 95% |
|---|---|---|---|---|---|---|---|
| 10 | 120 | no | 19% | 201 MB | 2-4 ms | 5 ms | 258 ms |
| 25 | 300 | no | 45% | 263 MB | 3-5 ms | 18 ms | 271 ms |
| 50 | 600 | no | 81% | 334 MB | 7 ms | 89 ms | 316 ms |
| 10 | 120 | yes - 1.6 GB in 160 s | 29% | 229 MB | 7-8 ms | 125 ms | 291 ms |

**v2.0, on 2026-10-29** (the same machine, the test server held to 300 MB and the bots to 250 MB
beside the live game; a smaller pack, so a game took the bots ~55 s):

| Games at once | Screens | Media | Test server CPU (one core) | Test server memory | Round trip, 95% | Buzz settled, 95% |
|---|---|---|---|---|---|---|
| 5 | 60 | no | ~52% at the start, then ~12% | ~100 MB | 3 ms | 257 ms |
| 10 | 120 | no | ~50% at the start, then ~20% | ~115 MB | 6 ms | 262 ms |
| 5 | 60 | yes - 900 files, 23 MB | ~16% | ~100 MB | 3 ms | 255 ms |

Every game played to its end, every file arrived, and the live server beside it stayed at
~0.3% CPU and ~120-150 MB, with ≥ 290 MB of the machine still free. Module cells aren't in the
bots' game - a module's brain runs in the host's browser, and the server only carries its
messages - so these are the server's own figures under v2.

A buzz is settled over a 250 ms window, so ~255 ms is the floor; the server added a few
milliseconds at 10 and 25 games, ~60 at 50 - where the bots and the server were fighting
for the same two cores. Nothing failed at any step: every game played to its end, every
file arrived.

**What that means at people's pace.** The bots picked ~20 questions a minute in every game;
people pick ~1.5 (≈70 questions in ~45 minutes) - about 13 times fewer moves, and the CPU a
game costs scales with its moves. Memory scales with screens: ~0.32 MB each over a resting
~150 MB.

**What that means for today's machine** (2 Arm cores, 12 GB) - worked out from the figures
above, not measured on it yet:

| | Today's machine (2 cores, 12 GB) |
|---|---|
| Screens at once | 1,000 - the `SVOYAK_MAX_CONNECTIONS` cap, not the machine (~470 MB of memory) |
| Games at once (12 screens) | **~80**, set by that cap; `SVOYAK_MAX_ROOMS` allows 200 rooms |
| CPU at people's pace | ~10% of a core at 80 games; one core would carry ~600 |
| What runs out first | the caps, which can be raised; then the one Node process's core, near ~600 games |

Memory is no longer the limit it was on 1 GB. Until a load test on this machine confirms
them, these are estimates.

**Traffic is the real limit on a metered host.** A 12-screen game on a 33 MB pack sends
~375 MB, so Oracle's free 10 TB is ~27,000 such games a month; one busy evening of 80 games
is ~30 GB.

**The editor's media helper** (downloading a pack's links, converting with ffmpeg) runs on
the same machine, so it gives way to the games: two downloads at once per address and four in
all, passed straight through rather than held in memory; one conversion at a time for the
whole server, written to disk and run at the lowest CPU priority. Past that it answers «busy»
and the editor tries again by itself; the hourly and daily allowances are in the README's
limits.

**Against SIGame:** about 7,000 games a day, ~220 at once on average and several hundred at
an evening peak - past one process (see «Growing»).

**How to measure again** (on the server, nothing billed): start a second container from
`svoyak:live` on the compose network with its own data volume and the limits set to `0`, copy
a pack to the machine, and run `node --import tsx src/testing/loadGame.ts
http://<that container>:7777 <pack.siq> 8 3 <games> [media|no-media]` from a third. Its own
minute history (`<data>/metrics/history.sqlite`) records the CPU, memory and delay. Watch the
machine's free memory: the live server shares it.

## Growing

- **On Oracle, for free:** the Always Free allowance is 4 Arm cores and 24 GB in all; this
  machine uses half. Its shape can be raised in the console (the machine restarts; Arm
  capacity in a region is sometimes «out of host capacity», then try again later). More
  cores help ffmpeg and the proxy, not the games: those run on one Node process, one core.
- **Past one core** (several hundred games at once) the rooms would be split across
  several processes or machines by room. A room is self-contained, so the design allows it,
  but nothing here does it yet.
- **Past the free 10 TB a month**, traffic is billed (see «What it costs»); the traffic brake stops new
  games before that by default.
