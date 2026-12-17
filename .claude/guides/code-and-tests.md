# Code and tests

## Testing

- Tests live next to the source: `thing.ts` → `thing.test.ts`.
- Arrange / Act / Assert with blank lines between sections, no comment headers.
- `describe` per unit, `it` per case.
- Assert on observable outcomes — returned values, call arguments — not internals.
- End-to-end conventions, the smoke tag, and how a bug gets a test: `handbook/qa/test-plan.md`.
  A bug found while writing a test is filed, never fixed quietly inside the test change.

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
