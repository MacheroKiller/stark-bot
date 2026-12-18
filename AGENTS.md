# AGENTS.md

Guidance for AI coding agents (and humans) working on **stark-bot**, a
WhatsApp group bot written in TypeScript, run with **Bun**, talking to
WhatsApp through **Baileys 7**, with MongoDB for persistence.

## Commands

```bash
bun install                 # dependencies (bun.lock is the lockfile CI uses)
bun run start               # run the bot (needs .env, MongoDB, QR pairing)
bun run dev                 # watch mode
bun test                    # all tests (bun:test), no WhatsApp/Mongo needed
bun test src/core/quote     # one folder
bunx tsc --noEmit           # type check (CI runs this + bun test)
bun run quote:preview       # render Quote Sticker samples → artifacts/quote-previews/
docker compose up -d        # containerized bot
```

There is no linter or formatter configured; follow the surrounding style
(2-space indent, double quotes, trailing commas, `import type` for types —
`verbatimModuleSyntax` is on).

## Layout

```
src/
  main.ts, bootstrap.ts          entry + wiring (DB, command seeding, WhatsApp, schedulers)
  commands/                      one class per command (implements CommandHandler)
    command.registry.ts          list of handler instances (aliases = separate instances)
    commands.enum.ts             command strings
    handle-command.ts            dispatch: global/group config, owner/admin/casino gates
    <area>/*.command.ts          casino/, config/, economy/, games/, moderation/, utility/
  core/                          domain logic, mostly pure and unit-tested
    quote/                       Quote Stickers (/q): see "Quote Stickers" below
    whatsapp/                    Baileys client, event handlers, send helpers, message cache
    casino/, games/, player/, menus/, summary/, schedulers/
  database/                      Mongo models, interfaces, services (+ tests)
  shared/utils/                  jid, logger, env, owner, cache, concurrency, …
  scripts/                       one-off / dev scripts (bun run …)
assets/fonts/                    bundled fonts (see assets/fonts/README.md for licences)
```

## Conventions

- **User-facing text is Spanish** (rioplatense "vos": *respondé*, *probá*);
  code, comments and README are English.
- A new command = class in `src/commands/<area>/`, string in
  `commands.enum.ts`, instance in `command.registry.ts`, entry in
  `core/menus/help.menu.ts`. Authorization (`requiresAdmin`,
  `requiresOwner`, `requiresCasino`, `locked`) is declared on the handler and
  enforced centrally in `HandleCommand` — don't re-check inside commands.
- Keep Baileys out of domain code: normalize WhatsApp data at the edge and
  inject dependencies (see `core/quote/quote.extractor.ts`, `QuoteServiceDeps`).
- Errors from one message must never stop the bot: catch, log (no message
  contents in logs), answer the chat with a short generic message.
- Don't persist user content unless a feature needs it; prefer bounded,
  expiring in-memory caches (`shared/utils/cache/ttl-cache.ts`).
- Never send conversation data to third-party services (the weekly summary
  LLM is the only, opt-in exception).
- Env vars are for deployment differences only; feature knobs live in
  config modules (e.g. `core/quote/quote.config.ts`).

## WhatsApp / Baileys notes

- Baileys **7.2.3**. Participants may be identified by phone JID
  (`…@s.whatsapp.net`) or **LID** (`…@lid`); keys can carry `participantAlt`.
  Use `normalizeUserJid`, `jidUser`, `isLidJid`, `phoneFromJid` from
  `shared/utils/jid/jid.ts`; LID→PN via
  `sock.signalRepository.lidMapping.getPNForLID`.
- Replies carry `contextInfo.{stanzaId, participant, quotedMessage}` but no
  author name and no timestamp. `core/whatsapp/message-cache.ts` remembers
  pushNames and send times from `messages.upsert` (memory only).
- Never surface view-once media.
- Static stickers: 512×512 WebP ≤ 100 KB; animated ≤ ~1 MB
  (`commands/utility/sticker.convert.ts`).

## Testing

- `bun:test`, colocated `*.test.ts`. Tests must not need a WhatsApp session,
  network or MongoDB; use fictitious data only (no real names/numbers).
- **`mock.module` leaks across test files in the same `bun test` process, and
  a second `mock.module` of an already-mocked module does *not* replace it.**
  Several existing tests mock `core/whatsapp/send-message` with only
  `sendMessageToGroup`. Therefore:
  - prefer constructor/parameter injection over `mock.module`;
  - don't statically import `send-message` / `client` from modules you want
    to unit-test — load WhatsApp wiring lazily (see `quote.service.ts` →
    `quote.whatsapp.ts`);
  - when you must mock, mock a module nobody else mocks, before importing.
- `bun test --randomize` already fails on `main` because of this leakage;
  CI uses the default order.

## Quote Stickers (`src/core/quote/`)

Pipeline: `quote.options` (parse `/q` args) → `quote.extractor` (Baileys
reply → `QuoteMessage`, injected deps) → `quote.renderer` (@napi-rs/canvas,
pure, layout via `text-format` + `text-layout`) → `quote.sticker` (sharp →
512×512 WebP ≤ 100 KB) → send. `quote.service` orchestrates with a
`Semaphore`; `quote.whatsapp` holds the real socket wiring; `avatar.service`
downloads profile pictures (WhatsApp CDN allowlist, timeout, byte cap, TTL
cache). Visual changes: run `bun run quote:preview` and look at the PNGs —
tests passing is not enough. Colour emoji needs Noto Color Emoji installed
(Docker does it; see `assets/fonts/README.md`).

## Git

- Branch from `main` (`feat/…`, `fix/…`), PRs into `main`; CI must be green.
- Don't commit `.env`, `auth/`, `artifacts/` or large font binaries.
