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

**A game that hangs restarts by itself.** Docker restarts a process that has exited, and a hung
one never does, so a watcher inside the game ends it after 30 silent seconds
(`SVOYAK_FREEZE_LIMIT_SECONDS`, set by the image). Games come back paused as of their last save.
Where it hung is in the log and in Sentry («The server hung for…»): each one is a bug to fix.

**A saved game that could not be read back** is an error too («Saved room set aside»). Its file
stays in `/var/lib/svoyak/rooms` as `<room>.json.bad` for a day; the other games are not touched.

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
  this machine). `systemctl list-timers svoyak-geo.timer` says when it runs next; to run it
  now, `sudo systemctl start svoyak-geo.service`.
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

**In short:** about 200 games at once with room to spare, ~400 at the very most - far past
today's cap of 1,000 screens (~80 games).

Measured on 2026-12-25 on today's machine (2 Arm cores, 12 GB) with v2.6.0 and
`packages/server/src/testing/loadGame.ts`: bots play whole games of a 159-question pack - a host
who reacts to every state, 8 players who buzz, stake and answer, 3 watchers - against a second
server on the same machine, on a closed network (nothing goes out, nothing is billed). The live
server beside it kept answering within 25 ms.

| Games at once | Screens | Media | Server CPU (one core) | Server memory | Server delay, 99% | Round trip, 95% | Buzz settled, 95% |
|---|---|---|---|---|---|---|---|
| 1 | 12 | no | 8% | 250 MB | 6-10 ms | 4 ms | 266 ms |
| 10 | 120 | no | 52% | 436 MB | 11-17 ms | 28 ms | 287 ms |
| 25 | 300 | no | 99% - full | 607 MB | 19-38 ms | 159 ms | 404 ms |
| 50 | 600 | no | full | 809 MB | 24-50 ms | 439 ms | 665 ms |
| 80 | 960 | no | full | 976 MB | 19-49 ms | 836 ms | 909 ms |
| 10 | 120 | yes - 3.1 GB in 330 s | 52% | 468 MB | 12-21 ms | 165 ms | 320 ms |
| 25 | 300 | yes - 7.7 GB in 458 s | 95% | 658 MB | 24-45 ms | 770 ms | 556 ms |

Up to 50 games every game played to its end and every file arrived. The 80 were cut off by the
test's own 14-minute limit, still playing; nothing had failed. A buzz is settled over a 250 ms
window, so ~255 ms is the floor.

**What that means at people's pace.** A bots' game plays ~30 questions a minute, people play
~1.5 (about 70 in 45 minutes): one bots' game is ~20 real ones. The server's one core gave out
at ~640 questions a minute, the pace of ~400 real games; half of that keeps buzzes quick. Memory
is no limit: ~0.9 MB a screen over a resting ~150 MB.

| | Today's machine, at people's pace |
|---|---|
| Games at once now | **~80** of 12 screens: the `SVOYAK_MAX_CONNECTIONS` cap of 1,000, at ~20% of a core |
| With the caps raised | **~200** games, ~2,400 screens: about half a core, ~2.5 GB |
| What runs out first | the one Node process's core, near ~400 games |

People do not spread out as evenly as bots, so the figures past 80 games are worked out from the
runs above, not played.

**Where the core goes:** most of it works out what changed for each screen, so that only that is
sent (since v2.5): more CPU than sending the whole room, and far less traffic. The same runs on
v2.5.2 took 45% of the core at 10 games and 91% at 25, so v2.6.0 costs about 15% more.

**Earlier runs**, on the Azure machine (2 Arm cores, 1 GB): 50 games of bots at 81% of a core on
2026-10-21, 10 games on 2026-10-29 with the test server held to 300 MB. Module cells aren't in the
bots' game: a module's brain runs in the host's browser, and the server only carries its messages.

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

**How to measure again** (on the server, with nobody playing; nothing billed): make a closed
network (`docker network create --internal`), start a second container from `svoyak:live` on it
with its own data volume and the limits set to `0`, copy a pack to the machine, and run `node
--import tsx src/testing/loadGame.ts http://<that container>:7777 <pack.siq> 8 3 <games>
[media|no-media]` from a third. Its own minute history (`<data>/metrics/history.sqlite`) records
the CPU, memory and delay. Give both a low `--cpu-shares`, so the live server goes first.

## Growing

- **A bigger machine is not free:** the Always Free allowance is 1,500 core-hours and 9,000
  GB-hours a month, which is this machine - 2 Arm cores and 12 GB - running all month. More would be
  billed, and would help ffmpeg and the proxy, not the games: those run on one Node process, one
  core.
- **Past one core** (several hundred games at once) the rooms would be split across
  several processes or machines by room. A room is self-contained, so the design allows it,
  but nothing here does it yet.
- **Past the free 10 TB a month**, traffic is billed (see «What it costs»); the traffic brake stops new
  games before that by default.
