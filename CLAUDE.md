# CLAUDE.md

Project instructions for Claude Code. The shared agent guide is the source
of truth — read it first:

@AGENTS.md

## Claude-specific notes

- Before finishing a change, run `bun run lint`, `bun run format:check`,
  `bunx tsc --noEmit` and `bun test`; these are the CI checks.
- For anything that renders images (quote stickers, casino GIFs/SVGs),
  generate samples and inspect them visually (`bun run quote:preview
  <scratch-dir>`), not just the tests.
- Keep diffs scoped: don't refactor unrelated commands, and don't "fix" the
  pre-existing `mock.module` leakage in other tests unless asked.
- Bot replies are Spanish with "vos"; keep the tone short and friendly, with
  the emoji prefixes already used (`⚠️`, `⏳`, `↩️`…).
- Never put real phone numbers, names or chat content in fixtures, logs or
  commit messages.
