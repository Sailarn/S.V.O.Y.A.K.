import { LIMIT_NAMES } from '../limits/settings.ts';

// Tests open rooms and send messages far faster than any table, all from one address. The
// limits' own tests set what they check.
for (const name of LIMIT_NAMES) process.env[name] = '0';
