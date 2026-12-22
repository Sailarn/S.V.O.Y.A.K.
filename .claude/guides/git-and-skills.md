# Git and skills

## Git

- **Conventional commits**, in semantic-release's syntax: `feat(scope): …`, `fix(scope): …`,
  `refactor(scope): …`, `chore(scope): …`, `docs(scope): …`, `test(scope): …`. Scopes are
  package or area names: `client`, `server`, `protocol`, `siq`, `admin`, `e2e`, `repo`,
  `i18n`, `entry`, `profile`. A push to main cuts a release from them and deploys it.
- One coherent unit per commit.
- **Never commit without explicit user instruction.**
- **Never push without explicit user instruction.**
- Remote: `git@github.com:Sailarn/S.V.O.Y.A.K..git`.

## Scripts

`scripts/` holds reusable, tracked tooling only (`play.mjs`, `lanAddresses.mjs`, `docKeys.mjs`). A one-off
script (a data fix, a migration, a check run once) goes in `scripts/local/`, which is
gitignored. When in doubt, it is a local script.

## Tasks

Tasks live on a private GitHub Projects board, not in a `TODO.md`. The flow is Backlog (later) or Todo, In
Progress, Done, with Manual Review Required for what the owner must test or decide. Note the
commit hashes in a finished card. Confirm with the user before creating or closing cards,
unless told to manage the board.

## Skills

| Situation | Skill |
|---|---|
| Executing a plan | `subagent-driven-development` |
| Something broken | `systematic-debugging` |
| Writing new code | `test-driven-development` |
| Finishing up | `verification-before-completion` → `requesting-code-review` |
| UI work | `frontend-design` |
| Clean code review | `clean-functions`, `clean-names`, `clean-general` |
