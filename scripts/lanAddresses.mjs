// This machine's IPv4 addresses on its networks, comma-separated, for `pnpm docker:dev` to
// hand the server in its container (`SVOYAK_LAN_ADDRESSES`): inside, the server sees only the
// container's own, and a phone can't open a link built from those.
import { networkInterfaces } from 'node:os';

const addresses = Object.values(networkInterfaces())
  .flatMap((entries) => entries ?? [])
  .filter((entry) => entry.family === 'IPv4' && !entry.internal)
  .map((entry) => entry.address);

process.stdout.write(addresses.join(','));
