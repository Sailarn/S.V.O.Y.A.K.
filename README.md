# S.V.O.Y.A.K.

A self-hosted team quiz in the SIGame format, played in the browser. The host reads the
questions, players race to buzz in from their phones, and scores move over several rounds —
on one TV or laptop for the table, and a phone in every player's hand.

It plays SIGame's own `.siq` question packs, with no accounts and nothing to install on the
phones: everyone joins by a link, a PIN or a QR code. The game itself is in Ukrainian,
Russian and English.

## What it does

- **Rooms for a table.** One server holds every room. A host, up to ten players and any
  number of watchers; a phone that drops comes back to its own seat, score and all.
- **The buzzer.** The host opens it; the first press wins, with an optional false-start
  lock-out for pressing too early. Pass, and the question ends once everyone has passed.
- **Every SIGame question type.** Plain questions; the cat in the bag and its variants;
  auctions; no-risk questions; for-everyone and everyone-stakes questions; lettered A–D
  choices, shown one at a time; picture-point questions, answered by tapping a spot; and
  the final round, themes struck off in turn.
- **Media, in step.** Pictures, audio and video from the pack play on every screen at the
  same moment; the host drives a shared player, each device keeps its own volume.
- **The host stays in charge.** Every step waits for the host or shows a countdown to when
  it moves on; verdicts can be changed afterwards from the chat; scores, the board and the
  turn to pick can be corrected; the game can be paused, or started over.
- **Between rounds,** a results screen with the standings, right and wrong answers, points
  won and lost, and the score round by round.
- **Older packs** (format 4 and below) are read through a separate legacy layer, the way
  SIGame converts them.
- **A pack editor,** in Chrome on a computer, laid out like SIGame's SIQuester: open `.siq`
  files from disk (several at once, moving rounds, themes and questions between them),
  edit every question type and its content, check the pack, normalize its media (links to
  files, video and sound to formats every device plays, ffmpeg optional), preview a
  question as the players will see it, and save back — what it saves still opens in
  SIGame.
- **Sounds of your own.** No sounds ship with the game; a host adds their own for each
  moment, kept on their device and exported or imported as a single zip.

## Running it

Requirements: Node 24 and pnpm 10. Optional: [ffmpeg](https://ffmpeg.org) on the machine
running the server, for the pack editor to convert video and sound into formats every
device plays.

```sh
pnpm install
pnpm dev
```

`pnpm dev` starts the server on port 7777 and the web app on port 5173, open to the local
network. Open `http://localhost:5173` on the host's machine, upload a `.siq` pack and
create a game.

### Playing at a table

Phones join over the same Wi-Fi: scan the QR code shown in the lobby (or put it on every
screen from the host's tools), open the link, or type the PIN. The QR code carries the
machine's own address on the network, not `localhost`.

### Game night: `pnpm play`

```sh
pnpm play              # build, open the Tailscale Funnel, serve the game on port 7780
pnpm play --close-tunnel # take the Funnel down
pnpm play --lan        # no tunnel: this Wi-Fi only
pnpm play --cloudflare # a Cloudflare quick tunnel instead of Tailscale
pnpm play --no-build   # skip the build, serve the last one
pnpm play --no-diagnostics # without the per-room diagnostics log
```

`pnpm play` builds the web app and runs the server serving it, the API and the live
connection on one port. With [Tailscale](https://tailscale.com) installed, logged in and
[Funnel](https://tailscale.com/kb/1223/funnel) enabled for the machine, it opens the game to
the internet at the machine's fixed `https://<machine>.<tailnet>.ts.net` address and makes it
the one every link and QR code uses — one link for everyone, phones on mobile data included,
the same every game night. The game starts at once; the first time, Tailscale can take
minutes to publish the address, and `pnpm play` says when the link is live. The Funnel then
stays open in the background after Ctrl+C, so the next game night starts with the link
already live — between games it answers with an error, and `pnpm play --close-tunnel` takes
it down. It points at port 7780, never at `pnpm dev`'s 7777. If the tunnel can't open, the
game starts on the Wi-Fi only. The machine's own address on the Wi-Fi works alongside, the
fallback if the tunnel drops mid-game; a TV on the same machine uses `http://localhost:7780`.
The Mac is kept awake while it runs; Ctrl+C stops the server.

Games survive a restart: every room is saved as it changes, and a game running when the
server stops (or crashes) comes back paused for the host to resume.

Any other address everyone can reach works too: set `SVOYAK_PUBLIC_URL` to it and every
link and QR code uses it.

### Settings

All optional, as environment variables for the server:

| Variable | Default | What it does |
|---|---|---|
| `PORT` | `7777` (`7780` for `pnpm play`) | The server's port |
| `HOST` | `0.0.0.0` | The address the server listens on |
| `SVOYAK_DATA_DIR` | `~/.svoyak` | Where packs, rooms, room sounds and logs are kept |
| `SVOYAK_PUBLIC_URL` | — | The address links and QR codes point to, instead of this machine's |
| `SVOYAK_CLIENT_DIR` | — | A built web app for the server to serve (`pnpm play` sets it) |
| `SVOYAK_AWAY_GRACE_SECONDS` | `60` | How long a dropped player has before the game pauses for them |
| `SVOYAK_SEAT_HOLD_SECONDS` | `180` | How long a dropped player's seat is held before it is freed |
| `SVOYAK_LINKS_PRIVATE` | — | `allow` lets a pack's links reach this machine and its local network; off, they reach only the open internet |

### Packs

Packs are SIGame's `.siq` files, made with SIGame's SIQuester or found where SIGame packs
are shared. None are included. A test pack covering every question type is built from
`fixtures/test-pack` (`./build.sh`).

## Development

```sh
pnpm check:ci    # lint and formatting (Biome)
pnpm typecheck   # TypeScript, every package
pnpm test        # Vitest, every package
pnpm e2e         # Playwright: a whole table in Chromium (host, phones, TV)
```

A pnpm monorepo, TypeScript throughout:

| Package | What it is |
|---|---|
| `packages/protocol` | The client–server message contract, and the rules both sides share |
| `packages/siq` | The `.siq` pack reader, with its legacy layer for older packs |
| `packages/server` | One Node process: HTTP, WebSocket, storage, the game engine |
| `packages/client` | React 19 + Vite, Tailwind CSS v4, zustand, i18next |
| `packages/e2e` | Playwright tests that seat a table and play through the real server and app |

The design documents and the decision log are kept privately; code comments cite
decisions as `D-xx`.

## Credits

- [SIGame](https://github.com/VladimirKhil/SI) by Vladimir Khil — the format, its question
  types and the rules this game follows, read from its source.
- Fonts: [Unbounded](https://fonts.google.com/specimen/Unbounded),
  [Onest](https://fonts.google.com/specimen/Onest) and
  [JetBrains Mono](https://www.jetbrains.com/lp/mono/), under the SIL Open Font License.
- [uqr](https://github.com/unjs/uqr) for QR codes and [fflate](https://github.com/101arrowz/fflate)
  for sound-set zips, both MIT.

## Licence

MIT — see [`LICENSE`](LICENSE). The sounds in `packages/client/public/sounds` are SIGame's and
are not covered by it until their origin is known.
