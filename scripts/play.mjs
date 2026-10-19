// Game night (D-130): the built client and the server on one port, open to the internet
// through Tailscale Funnel at this Mac's fixed address, which the QR code and the copied link
// use. The Wi-Fi address keeps working alongside, the fallback when the tunnel fails, and a TV
// on this Mac uses localhost.
//   pnpm play               build, open the Funnel, serve
//   pnpm play --close-tunnel  take the Funnel down, and nothing else
//   pnpm play --lan         no tunnel: this Wi-Fi only
//   pnpm play --cloudflare  a Cloudflare quick tunnel instead (blocked by the author's provider)
//   pnpm play --no-build    the last build as it is
//   pnpm play --no-diagnostics  without the per-room diagnostics log (D-137)
// Ctrl+C stops the server, which pauses running games on the way down. The Funnel stays open
// in the background: taken down, its public name is unpublished, and publishing it again can
// take Tailscale minutes. Kept open, the next game night starts at once. It points at this
// port only — not `pnpm dev`'s — so between games the link answers with an error, nothing more.
import { spawn, spawnSync } from 'node:child_process';
import { Resolver } from 'node:dns/promises';
import { existsSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
const SERVER = join(ROOT, 'packages', 'server');
const CLIENT_DIR = join(ROOT, 'packages', 'client', 'dist');
/** Not `pnpm dev`'s 7777: the Funnel stays open between games, and must never put the
 *  development server on the internet. */
const PORT = process.env.PORT ?? '7780';
const flags = new Set(process.argv.slice(2));

/** How long a Cloudflare tunnel gets to come up. */
const TUNNEL_WAIT_MS = 180_000;
/** How often the Funnel's public address is looked for while it is being published. */
const PUBLISH_POLL_MS = 5_000;
/** How long the Funnel's publishing is watched for: Tailscale says up to ten minutes. */
const PUBLISH_WATCH_MS = 15 * 60_000;
/** How long `tailscale funnel --bg` gets to set the Funnel up. */
const FUNNEL_SETUP_MS = 30_000;

function say(line) {
  process.stdout.write(`[play] ${line}\n`);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function hasCommand(name) {
  return spawnSync('which', [name], { stdio: 'ignore' }).status === 0;
}

/** Tailscale's own addresses (100.64.0.0/10): not reachable from the Wi-Fi. */
function isTailscale(ip) {
  const [first, second] = ip.split('.').map(Number);
  return first === 100 && second >= 64 && second <= 127;
}

function lanAddresses() {
  return Object.values(networkInterfaces())
    .flat()
    .filter((address) => address && address.family === 'IPv4' && !address.internal)
    .filter((address) => !isTailscale(address.address))
    .map((address) => `http://${address.address}:${PORT}`);
}

// Tailscale Funnel

/** This Mac's Funnel name, e.g. `my-mac.tail1234.ts.net`; null when Tailscale isn't running
 *  or isn't logged in. */
function funnelHost() {
  const status = spawnSync('tailscale', ['status', '--json'], { encoding: 'utf8' });
  if (status.status !== 0) return null;
  try {
    const name = JSON.parse(status.stdout).Self?.DNSName ?? '';
    return name ? name.replace(/\.$/, '') : null;
  } catch {
    return null;
  }
}

/** Whether the Funnel's address is on the internet yet. Asked of `ts.net`'s own name servers:
 *  a public resolver would remember "no such name" from before it was published. */
async function isPublished(host) {
  try {
    const [server] = await new Resolver().resolveNs('ts.net');
    const resolver = new Resolver();
    resolver.setServers(await new Resolver().resolve4(server ?? ''));
    return (await resolver.resolve4(host)).length > 0;
  } catch {
    return false;
  }
}

/** Says when the Funnel's address goes public, watching in the background: the game is
 *  already being served, on this Wi-Fi and to this Mac, while Tailscale publishes it. */
async function sayWhenPublished(host) {
  const deadline = Date.now() + PUBLISH_WATCH_MS;
  while (Date.now() < deadline) {
    await sleep(PUBLISH_POLL_MS);
    if (await isPublished(host)) {
      say(`the link is live: https://${host}`);
      return;
    }
  }
  say(`https://${host} is still not public — check the Tailscale admin console`);
}

/** Opens the Funnel to the server's port, in the background, where it stays (see above).
 *  Throws with what is wrong when it cannot. */
function openFunnel() {
  const result = spawnSync('tailscale', ['funnel', '--bg', PORT], {
    encoding: 'utf8',
    timeout: FUNNEL_SETUP_MS,
  });
  const output = `${result.stdout ?? ''}${result.stderr ?? ''}`;
  if (/not enabled/i.test(output)) {
    const approve = output.match(/https:\/\/\S+/)?.[0] ?? 'the Tailscale admin console';
    throw new Error(`Funnel is not enabled for this Mac — approve it at ${approve}`);
  }
  if (result.status !== 0) throw new Error(`tailscale funnel: ${output.trim() || 'no answer'}`);
}

/** Takes the Funnel down: the public link stops answering, and is unpublished. */
function closeFunnel() {
  const result = spawnSync('tailscale', ['funnel', '--https=443', 'off'], { encoding: 'utf8' });
  const output = `${result.stdout ?? ''}${result.stderr ?? ''}`.trim();
  say(result.status === 0 ? 'the tunnel is closed' : `tailscale funnel: ${output}`);
}

// Cloudflare quick tunnel

/** A Cloudflare quick tunnel: its process and its random https address. */
async function openQuickTunnel() {
  const tunnel = spawn(
    'cloudflared',
    ['tunnel', '--no-autoupdate', '--url', `http://localhost:${PORT}`],
    { stdio: ['ignore', 'pipe', 'pipe'] },
  );
  const address = await new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error('no address from cloudflared')),
      TUNNEL_WAIT_MS,
    );
    const read = (chunk) => {
      const text = String(chunk);
      // cloudflared also names its own API (api.trycloudflare.com) — that is not the tunnel.
      const found = text.match(/https:\/\/(?!api\.)[a-z0-9-]+\.trycloudflare\.com/);
      if (found) {
        clearTimeout(timer);
        resolve(found[0]);
      } else if (/failed to request quick Tunnel/.test(text)) {
        clearTimeout(timer);
        reject(
          new Error('Cloudflare gave no tunnel: api.trycloudflare.com is unreachable from here'),
        );
      }
    };
    tunnel.stdout.on('data', read);
    tunnel.stderr.on('data', read);
    tunnel.on('exit', (code) => reject(new Error(`cloudflared stopped (${code})`)));
  });
  return { process: tunnel, address };
}

/** The tunnel the flags ask for, opened: its process and the address everyone uses, or none.
 *  A tunnel that fails leaves the game on this Wi-Fi rather than not starting it. */
async function openTunnel() {
  if (flags.has('--lan')) return { process: null, address: '' };
  try {
    if (flags.has('--cloudflare')) {
      if (!hasCommand('cloudflared')) throw new Error('cloudflared is not installed');
      say('opening a Cloudflare quick tunnel…');
      return await openQuickTunnel();
    }
    const host = hasCommand('tailscale') ? funnelHost() : null;
    if (!host) throw new Error('Tailscale is not installed or not logged in');
    openFunnel();
    if (!(await isPublished(host))) {
      say(`publishing https://${host} — Tailscale can take minutes; the game starts meanwhile`);
      void sayWhenPublished(host);
    }
    return { process: null, address: `https://${host}` };
  } catch (error) {
    say(`${error.message} — playing on this Wi-Fi only`);
    return { process: null, address: '' };
  }
}

// The evening

if (flags.has('--close-tunnel')) {
  if (hasCommand('tailscale')) closeFunnel();
  process.exit(0);
}

if (!flags.has('--no-build')) {
  say('building the client…');
  const build = spawnSync('pnpm', ['--filter', '@svoyak/client', 'build'], {
    cwd: ROOT,
    stdio: 'inherit',
  });
  if (build.status !== 0) process.exit(build.status ?? 1);
}
if (!existsSync(join(CLIENT_DIR, 'index.html'))) {
  say('no built client — run without --no-build');
  process.exit(1);
}

const tunnel = await openTunnel();
const server = spawn(join(SERVER, 'node_modules', '.bin', 'tsx'), ['src/main.ts'], {
  cwd: SERVER,
  stdio: 'inherit',
  env: {
    ...process.env,
    PORT,
    SVOYAK_CLIENT_DIR: CLIENT_DIR,
    ...(flags.has('--no-diagnostics') ? {} : { SVOYAK_DIAGNOSTICS: '1' }),
    ...(tunnel.address ? { SVOYAK_PUBLIC_URL: tunnel.address } : {}),
  },
});
// The Mac stays awake while the server runs, and lets go when it stops.
if (hasCommand('caffeinate')) {
  spawn('caffeinate', ['-i', '-w', String(server.pid)], { stdio: 'ignore' });
}

say(tunnel.address ? `everyone: ${tunnel.address}` : 'no tunnel: this Wi-Fi only');
// The Mac reaches its own Tailscale name privately: the link opening here proves nothing.
if (tunnel.address) say('test that link on a phone with its Wi-Fi off — this Mac is no proof');
for (const address of lanAddresses()) say(`this Wi-Fi: ${address}`);
// The TV on this Mac skips the tunnel: its updates, media and sounds arrive at once instead of
// out to the internet and back, behind the phones' downloads.
say(`TV on this Mac: http://localhost:${PORT}`);
say('a phone keeps the address it started on all evening: its seat is kept per address');
if (!flags.has('--no-diagnostics')) say('diagnostics: ~/.svoyak/logs/rooms/<room>.jsonl');
if (tunnel.address && !flags.has('--cloudflare')) {
  say('the tunnel stays open after Ctrl+C, for a quick start next time (pnpm play --close-tunnel)');
}
say('Ctrl+C to stop');

let stopping = false;
function stop() {
  if (stopping) return;
  stopping = true;
  say('stopping…');
  tunnel.process?.kill();
  server.kill('SIGINT');
}
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
server.on('exit', (code) => {
  tunnel.process?.kill();
  if (!stopping && code !== 0) {
    say(`the server stopped (${code}) — is port ${PORT} taken (pnpm dev)?`);
  }
  process.exit(code ?? 0);
});
