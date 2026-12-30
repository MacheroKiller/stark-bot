<div align="center">

<img src="https://capsule-render.vercel.app/api?type=waving&color=0:0d0d0d,100:b3001b&height=180&section=header&text=stark-bot&fontSize=52&fontColor=ffffff&fontAlignY=36&desc=WhatsApp%20group%20bot%20%C2%B7%20games%20%C2%B7%20economy%20%C2%B7%20moderation&descAlignY=58&descSize=18" width="100%" alt="stark-bot"/>

<img src="https://readme-typing-svg.demolab.com/?font=JetBrains+Mono&weight=600&size=22&duration=3000&pause=900&color=E0142B&center=true&vCenter=true&width=640&lines=Message+rankings+and+daily+rewards;Casino%2C+horse+races+and+an+RPG;Fishing%2C+trades+and+an+enchanting+anvil;Quote+stickers+from+any+reply;Running+24%2F7+on+Railway" alt="typing"/>

<p>
  <a href="https://github.com/MacheroKiller/stark-bot/actions/workflows/ci.yml"><img src="https://github.com/MacheroKiller/stark-bot/actions/workflows/ci.yml/badge.svg" alt="CI"/></a>
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript"/>
  <img src="https://img.shields.io/badge/Bun-000000?style=flat-square&logo=bun&logoColor=white" alt="Bun"/>
  <img src="https://img.shields.io/badge/Baileys%207-25D366?style=flat-square&logo=whatsapp&logoColor=white" alt="Baileys"/>
  <img src="https://img.shields.io/badge/MongoDB-47A248?style=flat-square&logo=mongodb&logoColor=white" alt="MongoDB"/>
  <img src="https://img.shields.io/badge/Docker-2496ED?style=flat-square&logo=docker&logoColor=white" alt="Docker"/>
  <img src="https://img.shields.io/badge/Railway-0B0D0E?style=flat-square&logo=railway&logoColor=white" alt="Railway"/>
  <img src="https://img.shields.io/badge/License-MIT-b3001b?style=flat-square" alt="MIT"/>
</p>

<p>
  <a href="#-highlights"><b>Highlights</b></a> ·
  <a href="#-how-a-message-flows"><b>How it works</b></a> ·
  <a href="#current-commands"><b>Commands</b></a> ·
  <a href="#-prerequisites"><b>Setup</b></a> ·
  <a href="#-architecture"><b>Architecture</b></a> ·
  <a href="#-roadmap"><b>Roadmap</b></a>
</p>

</div>

A lightweight WhatsApp bot built with [Baileys](https://github.com/WhiskeySockets/Baileys) and [Bun](https://bun.com/), backed by MongoDB for persistent group/user data. It's the successor to an earlier Next.js-based bot (`wpp-bot`, now deprecated) — rebuilt from scratch with a leaner runtime, a cleaner command architecture, and no framework overhead it didn't need.

## ✨ Highlights

<table>
  <tr>
    <td width="33%" valign="top">
      <h3>🛡️ Groups &amp; moderation</h3>
      <p>Owner-approved groups, message rankings with daily rewards, <code>/mute</code>, <code>/ban</code>, safe <code>/purge</code> and per-group command menus.</p>
      <p><code>/help group</code> · <code>/help admin</code></p>
    </td>
    <td width="33%" valign="top">
      <h3>🎰 Casino &amp; races</h3>
      <p>Sic Bo, Roulette and Blackjack tables with animated results, Coinflip, and multiplayer horse races with live odds.</p>
      <p><code>/help casino</code></p>
    </td>
    <td width="33%" valign="top">
      <h3>⚔️ Player RPG</h3>
      <p>HP that regenerates, 10 tiers of swords, <code>/attack</code> to steal money, liquors, drug buffs and luxuries — all in <code>/shop</code>.</p>
      <p><code>/player</code> · <code>/help player</code></p>
    </td>
  </tr>
  <tr>
    <td width="33%" valign="top">
      <h3>🎣 Fishing</h3>
      <p>Six rods, loot tables with XP, an anvil for Luck of the Sea and Lure books, and button-driven trades between players.</p>
      <p><code>/help fish</code></p>
    </td>
    <td width="33%" valign="top">
      <h3>💬 Stickers</h3>
      <p>Images and videos to stickers, and Quote Stickers that turn any replied message into a WhatsApp bubble.</p>
      <p><code>/help quote</code></p>
    </td>
    <td width="33%" valign="top">
      <h3>🤖 Weekly AI summary</h3>
      <p>Opt-in per group: every Friday an LLM sums up the week. Messages are kept 14 days and only for opted-in groups.</p>
      <p><code>/setsummaryprompt</code></p>
    </td>
  </tr>
</table>

<div align="center">
  <img src="docs/images/quote-reply.webp" width="32%" alt="Quote sticker of a reply"/>
  <img src="docs/images/quote-formatted.webp" width="32%" alt="Quote sticker with WhatsApp formatting"/>
  <img src="docs/images/quote-light.webp" width="32%" alt="Quote sticker, light theme"/>
  <br/><sub>Quote Stickers rendered by the bot (<code>/q</code>, <code>/q light</code>), with sample data.</sub>
</div>

<div align="center">
  <br/>
  <img src="docs/images/race.gif" width="640" alt="Animated horse race and podium"/>
  <br/><sub>A horse race as the group sees it (<code>/race</code>): animated run and final podium.</sub>
</div>

## 🧭 How a message flows

```mermaid
flowchart LR
    wa([📱 WhatsApp group]) <--> sock[Baileys socket]
    sock --> up[messages.upsert<br/>handler]
    up --> count[Message counter<br/>and rankings]
    up --> gate{HandleCommand<br/>global · group · role<br/>casino gates}
    gate --> cmd[Command class]
    cmd --> core[Core domain<br/>casino · player · fishing · quote]
    core --> db[(MongoDB)]
    sched[⏰ Schedulers<br/>rewards · summaries] --> db
    sched --> sock
    cmd -- reply / buttons / stickers --> sock
```

<details>
<summary><b>📋 All features</b></summary>

- **WhatsApp connectivity** via Baileys, with automatic reconnection handling and QR-code pairing on first login, also from an optional password-protected web page (`/qr`).
- **Persistent storage** in MongoDB: groups are registered on join, and messages sent per user/group are tracked.
- **Group allowlist**: new groups start `pending` and stay inert until an OWNER approves or rejects them via DM — no group runs commands or gets counted until it's explicitly allowed in.
- **Owner role**: a fixed list of WhatsApp numbers (set via env, never in the database) that can approve/reject groups, and manage command access globally — the highest privilege level is never database-configurable, so it can't be granted by a bug or unauthorized DB access.
- **Per-group and global command configuration**: the bot owner can enable/disable individual commands or change their admin requirement for one group (`/groupconfig`), or disable a command across every group at once (`/globaldisable`) — useful while testing changes. Group admins can switch the whole bot off and on in their group (`/disable bot` / `/enable bot`).
- **Command system**: a simple, extensible command registry — each command is its own class implementing a shared interface, looked up via a `Map` for O(1) dispatch.
- **Safe destructive operations**: `/purge` and `/reset` require a two-step confirmation (dry-run, then `confirm`, with a 2-minute window) and respond over DM to the admin who ran them, never in the group itself. `/purge` also respects a cooldown after a recent `/reset`, so it can't wipe an entire group's counters in one pass.
- **Dev/prod isolation**: in development mode, the bot only responds in an explicit allowlist of test groups (`DEV_ALLOWED_GROUP_JIDS`), so a local instance can't collide with the production bot in real groups.
- **Structured logging** with level filtering and a JSON output mode, ready for production log aggregation.
- **Dockerized**: `Dockerfile` + `docker-compose.yml` for containerized deployment.
- **Unit tests** with Bun's built-in test runner, covering the database service layer, command dispatch, and shared utilities.
- **Admin role management**: group admins are synced automatically on join and kept up to date in real time, powering admin-only commands.
- **Group name sync**: stored group names follow WhatsApp renames — live (`groups.update`), on every connect (renames made while offline) and whenever `/groups` runs.
- **Self-documenting commands**: `/help` dynamically lists available commands, factoring in global and per-group configuration, and scoped to what the requesting user (member, admin, or owner) can actually run.
- **Moderation helpers**: `/mute` deletes every new message from a user, `/mimic` echoes a user's text with all vowels turned into "i", and `/invoke` rings a member with a real WhatsApp voice call (the bot speaks a line when they answer).
- **Group economy** (per group): a wallet per user, `/payday` daily cash, a welcome bonus of $ 1.000 when someone joins an approved group, and **daily message-ranking rewards** paid automatically at 00:05 (America/Bogota) — 1st $ 1.000, 2nd $ 700, 3rd $ 500, down to the 10th place. `/casino enable` turns casino games on without resetting wallets, the house bank, or fishing inventory.
- **Casino**: Sic Bo, Roulette and Blackjack tables (timed rounds, animated GIF results, WhatsApp buttons for blackjack) plus an always-on Coinflip; a rare "machine malfunction" pays x3, and long winning streaks can trigger the casino's "revenge" stealing part of the winnings. A global casino bank tracks the house result per game.
- **Horse races** (`/race`): multiplayer group races with fixed estimated odds, virtual stakes, animated racing and podium, persistent payouts and statistics. See [Horse races](#horse-races).
- **Player system (RPG)** (available without the casino): HP that regenerates by the next day after a knockout, `/attack` with swords (a knockout steals the victim's money), healing liquors, timed drug buffs (only with the casino on), and luxuries that can't be stolen — all bought in `/shop`.
- **Fishing** (available without the casino): rods 1–6, loot tables with XP and levels, an anvil with Luck of the Sea / Lure enchanted books (apply any level directly, or combine two equal books into the next level), an inventory, and player-to-player trades or gifts driven by buttons (`/trade @user`). The owner can grant XP, loot, books, the anvil or a rod (including already enchanted) with `/give`.
- **Stickers**: `/sticker` turns images or videos (with sound) into stickers, and **Quote Stickers** (`/q`) turn any replied message into a WhatsApp-bubble sticker — see [Quote Stickers](#quote-stickers).
- **Message-leader announcements**: the group is notified when someone takes the #1 spot of the message ranking.
- **Weekly AI summary** (opt-in per group with `/setsummaryprompt`): every Friday at 16:50 (America/Bogota) an LLM (Gemini, OpenAI or any OpenAI-compatible API) writes a summary of the week's messages. Message text is logged only for opted-in groups and expires after 14 days. The owner can also ask the configured model directly with `/ia`.

</details>

## 📚 Feature guide

### Current commands

| Command                                                                       | Description                                                                                                                                                                                                              |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `/ping`                                                                       | Health check — replies "Pong!"                                                                                                                                                                                           |
| `/find [@mention]`                                                            | Shows a user's message count and ranking position in the group. Defaults to the sender if no one is mentioned.                                                                                                           |
| `/findtop <position>`                                                         | Shows whoever holds a given ranking position — e.g. `/findtop 1` returns the top sender.                                                                                                                                 |
| `/help [section\|game]` | Lists available commands, dynamically scoped to global config, per-group overrides, and the requester's role. `/help <section>` opens a section (`group`, `player`, `casino`, `shop`, `fish`, `admin`, `owner`); `/help <game>` its rules (`coinflip`, `sicbo`, `roulette`, `blackjack`, `race`, `quote`). |
| `/race [bet\|status\|horses\|mybet\|cancel\|history\|stats\|help]` | Multiplayer horse races with virtual group wallets (casino must be enabled). |
| `/job`                                                                        | Shows a list of places to look for job opportunities.                                                                                                                                                                    |
| `/top`                                                                        | Shows the top message senders in the current group. **Admin-only.**                                                                                                                                                      |
| `/reset` | Resets the message counter (`totalMessagesSent`) for every user in the group. **Admin-only.** The admin gets a DM with ✅ Confirmar / ❌ Cancelar buttons (or `/reset confirm` / `/reset cancel` in the group, within 2 minutes). |
| `/ban [@mention]`                                                             | Removes a user from the group. **Admin-only** — requires the bot itself to be a group admin.                                                                                                                             |
| `/purge` | Removes every user with fewer than 5 messages sent, as an inactivity cleanup. **Admin-only.** The admin gets a DM with the count and ✅ Confirmar / ❌ Cancelar buttons (or `/purge confirm` / `/purge cancel` in the group, within 2 minutes); blocked for a cooldown period after a recent `/reset`. |
| `/setmessages @mention <n>`                                                   | Manually sets a user's message counter — useful to shield someone from `/purge`. **Admin-only.**                                                                                                                         |
| `/groups [number\|name\|pag n]` | Lists every group the bot knows (numbered, with status, bot on/off and whether the bot is still in it), 5 per page with ⬅️ Anterior / Siguiente ➡️ buttons (`/groups pag 2`), or shows one group's status and configuration. Stored group names are refreshed from WhatsApp on every call. **Owner-only, private chat only.** |
| `/approve [number\|name]` / `/reject [number\|name]` | Approves or rejects a pending group. The group can be given by its `/groups` number, its name (accents/case ignored, a unique fragment is enough) or its JID; with no argument, lists the pending groups. **Owner-only.** |
| `/groupconfig [group]` / `/groupconfig [group] /command <enable\|disable> [admin\|public]` | Without a command, opens a paged menu of the group's commands with their state (on, off, off everywhere) and access (admins/public); tapping one opens its detail with buttons to switch it on/off and between admins and public. The typed form still works. The group is a `/groups` number, name or JID, and can be omitted when run inside that group (from DM with no group, it offers buttons to pick one). Toggling alone keeps the access level set before. Also reachable from the ⚙️ button in `/groups <n>`. **Owner-only.** |
| `/enable bot` / `/disable bot` | Master switch for the group. While disabled the bot ignores the group completely — no commands, no message counting, no moderation, rewards or summaries — except `/enable bot`. Both post a notice in the group and DM the owners. **Admins + owner, locked**, and exempt from `/groupconfig` and `/globaldisable`. |
| `/id [@mention]` | Sends the user's data (JID, number when visible, role, messages and ranking, HP, balance, mute/mimic state) to the requester's private chat. Defaults to the replied-to user, then the sender. **Admins + owner, locked.** |
| `/globaldisable [/command [reason]]` / `/globalenable [/command]` | Disables or re-enables a command across every group at once. Without a command, both open a paged menu where each button switches a command everywhere; after a change the menu is shown again. **Owner-only.** A small set of commands that manage the bot itself is exempt from ever being disabled this way, so the owner can never lock themselves out. |

### Interactive buttons

Several replies carry WhatsApp buttons (`sendButtons` in `src/core/whatsapp/send-buttons.ts`; helpers and limits in `src/core/whatsapp/buttons.ts`). WhatsApp allows up to **10 quick-reply buttons** per message, or up to **3 call-to-action buttons** (link, copy, call), never both kinds in one message.

A button runs a command, exactly as if the user had typed it, so every permission check still applies and a forged button grants nothing:

- `cmd:<command>` runs in the chat where it is pressed (`commandButton`).
- `gcmd:<groupJid> <command>` runs in that group even when pressed in a private chat (`groupCommandButton`) — used by the `/reset` and `/purge` confirmations sent to the admin's DM. The bot reacts ✅ to the press in the DM.

Where they appear: `/help` (one button per section), the pending-group DM to owners (Aprobar / Rechazar / Ver detalle), `/approve` and `/reject` with no argument (one button per pending group), `/groups` (one per group on the page plus Anterior / Siguiente; under a group's detail: approve/reject, bot on/off, casino on/off), and the `/reset` / `/purge` confirmations. If buttons can't be sent the bot falls back to plain text with the commands. The casino keeps its own `bj:` buttons for blackjack.

### Group approval workflow

Every group starts in a `pending` state the moment the bot is added to it — it stays functionally inert (no message counting, one "not authorized" notice per command attempt) until an owner explicitly approves it:

1. The bot is added to a group → the group is created as `pending`, and every configured OWNER gets a DM with the group's number (as in `/groups`), name and participant count, plus ✅ Aprobar / 🚫 Rechazar / 🔎 Ver detalle buttons.
2. An owner runs `/approve <number|name>` or `/reject <number|name>` from their own DM with the bot (`/approve` alone lists the pending groups).
3. On approval, the group is marked `approved` and gets a welcome message + `/help`. On rejection, it's marked `rejected` and stays silent from then on.
4. If the bot is removed from the group (kicked, it leaves, or the group is deleted), everything stored for that group is deleted — the group record, its users, player and fishing profiles, wallets, weekly-summary config, logged messages and reports, and horse race history — and the owners get a DM. Adding the bot back registers the group as `pending` again. The shared casino bank is not touched. Removals that happen while the bot is offline are not detected.

### Admin role management

Admin status is tracked per user/group in MongoDB (`isAdmin` field) and kept in sync automatically, with no manual setup required:

- **On group join / metadata refresh** (`groups.upsert`): the bot reads the group's participant list and marks existing admins.
- **On promote/demote** (`group-participants.update`): admin status is updated in real time as the group's admin list changes.
- **On removal** (`group-participants.update` with `action: "remove"`): the user's message count and admin flag are reset and they are marked as out of the group (`leftAt`, so `/purge` skips them); their inventory, fishing progress and wallet are kept for when they come back — this covers `/ban`, `/purge`, and manual kicks from the WhatsApp app alike, since they all funnel through the same event.

Commands can be restricted to admins by setting `requiresAdmin: true` on the handler — the check runs centrally in `HandleCommand`, so individual commands don't need to implement authorization logic themselves. A command marked `locked: true` has its admin requirement fixed permanently — no per-group override can turn a locked command public, which is enforced for anything destructive or administrative (`/ban`, `/purge`, `/reset`, `/setmessages`, `/groupconfig`, `/approve`, `/reject`, `/groups`, `/enable`, `/disable`, `/id`). Public commands are left unlocked so the owner can restrict them per group.

### Quote Stickers

Reply to any text (or image with caption) with `/q` and the bot answers with a sticker of that message drawn as a WhatsApp bubble: the **original author's** avatar, coloured name, the text with its formatting, and the original time. Everything is rendered inside the bot (no external APIs, no browser).

| Command | What it does |
|---|---|
| `/q` or `/quote` | Sticker of the replied message, dark theme |
| `/q dark` · `/q light` | Dark (default) or light WhatsApp theme |
| `/q anonymous` | Hides the author: generic avatar, "Anónimo", no profile picture fetched |
| `/q image` | Sends a high-resolution PNG instead of a sticker |
| `/q reply` | Also draws the message the author was replying to (when known) |
| `/help quote` | Options and examples |

Options combine in any order: `/q light anonymous image`, `/q dark reply`. Spanish aliases work too (`claro`, `oscuro`, `anónimo`, `imagen`, `respuesta`). `/sticker` replying to a text message produces a default `/q` sticker; images and videos keep working exactly as before.

**What is rendered**

- `*bold*`, `_italic_`, `~strike~`, `` `code` `` / ```` ```mono``` ```` (WhatsApp rules: markers only at word boundaries), links and @mentions (shown as names) highlighted.
- Line breaks, paragraphs, repeated spaces, long words/URLs (broken by grapheme), any alphabet covered by Roboto/DejaVu, and colour emojis (skin tones, flags, ZWJ families) via Noto Color Emoji.
- Long messages are cut at 1000 characters / 22 lines with "…" so a sticker can never become huge.
- Images: the photo (aspect ratio kept, extreme ones cropped like WhatsApp thumbnails) with its caption below; if the photo can't be downloaded, the caption alone; view-once media is never quoted.
- Stickers: quoted as the message itself or as the message it replied to (`/q reply`); animated ones show their first frame. Replied-to photos show a thumbnail.
- Output: 512×512 WebP with a transparent background, ≤ 100 KB (quality lowered step by step only if needed).

**Where names, @usernames and times come from.** WhatsApp doesn't include the author's name or the send time inside a reply. The bot keeps a small in-memory cache (bounded, expiring, never written to disk) of recent senders' display names, WhatsApp **@usernames** and message times as messages arrive. The bubble shows the profile name in the author's colour and, when the person has one, their `@username` in grey next to it. If the bot never saw the author write (e.g. after a restart), it looks the `@username` up in the group's member list (cached 10 minutes), so even silent members get `@username` instead of a generic label. Only when there is no name and no username does it fall back to the phone number, or "Participante" for hidden-number LID users. Unknown times are omitted — the current time is never printed as if it were the original one. Profile pictures are fetched from WhatsApp on demand (HTTPS WhatsApp CDN only, 5 s timeout, 2 MB cap) and cached in memory for 15 minutes; private or missing pictures use a default silhouette.

**Anonymous mode** hides the author's name, picture and id — it does **not** scrub personal data written inside the message text itself.

**Try it without WhatsApp**

```bash
bun run quote:preview                 # writes PNG + WebP samples to artifacts/quote-previews/
bun run quote:preview /tmp/previews   # or to any folder
```

The renderer only needs a plain object, so you can also call it directly:

```ts
import { renderQuotePng } from "./src/core/quote/quote.renderer";
const png = await renderQuotePng(
  { id: "1", type: "text", text: "Hola *mundo* 👋", author: { id: "x", displayName: "Ana" } },
  { theme: "dark", includeReply: false },
);
```

**Configuration** lives in `src/core/quote/quote.config.ts` (limits, sticker size, WebP quality, avatar cache TTL/size/timeout, max concurrent renders = 3 with a queue of 20, time zone). Colours are in `quote.themes.ts`.

**Fonts / Docker.** Roboto and Roboto Mono ship in `assets/fonts/` (licences there). The colour emoji font is too large to commit: the Docker image installs `fonts-noto-color-emoji`; locally install it with your package manager or drop `NotoColorEmoji.ttf` into `assets/fonts/` (see `assets/fonts/README.md`). `@napi-rs/canvas` ships prebuilt binaries for linux x64/arm64 (glibc and musl), macOS and Windows — no system libraries needed.

**Troubleshooting**

| Symptom | Fix |
|---|---|
| Emojis look black & white | No colour emoji font found (warning in logs). Install `fonts-noto-color-emoji` or add `assets/fonts/NotoColorEmoji.ttf`. |
| Name shows `@username`, a phone number or "Participante" | The bot hasn't seen that person write since it started (profile names are only learnt from their messages). `@username` comes from the group member list; "Participante" means the person has no `@username` and a hidden number. |
| No time on the bubble | The quoted message is older than the bot's in-memory cache (24 h, cleared on restart). |
| `/q reply` shows only the main message | The inner quote wasn't available (WhatsApp strips it from replies; the bot only knows it if it saw the message live). |
| "Estoy generando muchas citas a la vez" | More than 23 quotes queued at once; retry in a few seconds. |

Known limitations: a few emoji ZWJ sequences (e.g. ❤️‍🔥, 🏳️‍🌈) are drawn as their component emojis because of how Skia shapes them; CJK/Arabic text needs a system font that covers it (picked up automatically if installed, e.g. Noto Sans CJK); right-to-left text is not mirrored.

### Horse races

An approved group with `/casino enable` can run one race at a time. Members play exclusively with virtual coins from their existing group wallet. The currency has no real-money value or conversion. Everything works using ordinary text commands with the bot's `/` prefix. `/r` is already used for roulette.

| Command | Description |
| --- | --- |
| `/race` | Start a race or show the active one, including its odds and deadline. |
| `/race bet 3 100` | Back horse #3 for 100 coins. Repeat with a different horse or amount to replace the current bet. |
| `/race status` | Show the stage, time left, number of bettors and total stakes. |
| `/race horses` | Show each horse's four traits, estimated winning probability and multiplier. |
| `/race mybet` | Show your bet and potential total payout. |
| `/race cancel` | Cancel your bet and recover its full stake while betting remains open. |
| `/race history` | Show the group's latest five completed races. |
| `/race stats` | Show your wins, losses, favorite horse, prizes, best win streak and recent results in that group. |
| `/help race` | Show all available actions. |

Each race closes automatically after 60 seconds, even if the initiator has left. By default there are six horses, one active bet per player, a 10–1,000 coin stake range and a 30-second cooldown between consecutive races. When the race finishes, the bot posts the animated classification and paid prizes. A race without bets can still finish as a normal exhibition.

#### Probability and virtual payouts

The field is generated independently of the bettors. Traits (speed, stamina, acceleration and consistency) affect the baseline speed, acceleration limit, late-race fatigue and random bursts. The engine integrates position and speed at 0.25-second steps over 240 m, records all snapshots, and interpolates finish times for classification. Per-race random form and segment-level variation allow all horses to win and change leads. Separate randomly generated seeds govern field/odds generation and the actual race. The actual simulation seed is saved before betting opens.

Public probabilities use 2,048 simulations of the generated field, with one-count smoothing. The fixed multiplier is based on `0.90 / (p + 2 × sampling standard error)`, rounded down to one decimal and constrained to x1.1–x8. The sample allowance and payout cap help keep the expected virtual return below the stake. This is an estimate, and individual races remain random. The multiplier **includes the original stake**. A winning 100-coin bet at x2.3 gets 230 coins in total, including 130 coins of profit. Fractional coins are rounded down. There are no loss-recovery bonuses, streak-based intervention or player-dependent outcomes in this game.

#### Persistence and recovery

- The command uses the usual global/group authorization and casino gate. `src/core/casino/race/` contains the independent simulation, state machine and messages. `src/core/schedulers/race.scheduler.ts` polls MongoDB at startup and every two seconds. Each group is processed independently.
- The lifecycle is `CREATED → BETTING → LOCKED → RUNNING → SETTLING → COMPLETED`. Before a result exists, a disabled casino/bot, removed group or race overdue by an hour can lead to `CANCELLED` and a full refund. Once a result exists, the scheduler finishes settlement with that result, including after a restart. Disabling the casino finishes or cancels outstanding races; wallets and fishing inventory stay as they are.
- `horse_races` stores the active race, fixed odds, seed, rules, participants, snapshots and ordered finish. A partial unique index enforces one active race per group. `horse_race_receipts` deduplicates mutation message IDs across races. Both completed records and receipts expire after 90 days (TTL indexes). Group removal also erases race records; active stakes are reconciled before wallets are removed.
- `MongoRaceStore` operates on classic standalone MongoDB. Before moving coins, it persists one immutable pending operation in the race document. A revision check and the active-group unique index serialize competing writes. The existing `WalletService` and `CasinoBankService` apply each balance change and its ordered idempotency marker atomically within the same document using journaled writes. The wallet debit checks available funds in that write. A crash between documents leaves a recoverable pending operation, and the next scheduler tick completes it without repeating applied effects. During recovery, balances can reflect an operation before the race display catches up. The race blocks other mutations until recovery finishes.
- Bet changes debit or refund only the difference, and update the bank's `games.race.net` ledger. Settlement persists the payout plan and marks the race completed only after all effects finish. Ordered markers are kept per group lifetime, rather than an ever-growing list of individual operations. JID normalization moves outstanding wagers with the same journal. If both aliases had open bets, the canonical one is kept and the other is refunded; wallet merges also have a recoverable transfer marker. A receipt recorded before a crash that occurred before the pending operation was written can consume that message without charging any coins; the player can submit a new command.
- The persisted result is the sole input to rewards, classification and rendering. Final delivery has a persistent lease and retry state. If multimedia fails, the group gets the same textual classification and rewards. When the socket is offline, final delivery waits for reconnection. Failed sends are retried every 30 seconds, up to 24 attempts, without paying again. WhatsApp has no transactional send acknowledgement shared with MongoDB, so a crash immediately after a send can repeat the announcement. The recorded wallet effects remain idempotent.
- Statistics are derived from the retained completed races, scoped to the requesting group; cancelled bets and races do not count. The shared bank keeps its racing ledger when the casino is toggled.

#### Configuration and deployment

The settings live in [`race.config.ts`](src/core/casino/race/race.config.ts). No new environment flags or libraries are required. Change the values in the module and restart the bot.

| Setting | Default |
| --- | --- |
| `enabled`, `horseCount` | `true`, 6 (supports 4–6) |
| `bettingMs`, `cooldownMs` | 60,000 / 30,000 |
| `minBet`, `maxBet`, `maxBettors` | 10 / 1,000 / 256 |
| `minMultiplier`, `maxMultiplier`, `targetReturn` | 1.1 / 8 / 0.90 |
| `probabilitySamples`, `distance`, `stepSeconds` | 2,048 / 240 m / 0.25 s |
| `pollMs`, `abandonMs`, `maxConcurrentJobs` | 2,000 / 3,600,000 / 8 |
| `historyDays`, `historyLimit` | 90 / 5 |
| `media.width`, `media.height`, `media.fps`, `media.durationSeconds` | 960 × 540 / 16 FPS / 12 s |
| `media.podiumSeconds`, `media.crf`, `media.format` | 2 / 23 / `mp4-gif` (or `mp4-video`) |
| `media.maxConcurrent`, `media.timeoutMs`, `media.maxBytes` | 2 / 45,000 / 8 MiB |

**A classic standalone MongoDB instance is supported for `/race`.** Use the existing `DB_URI` (for example, `mongodb://localhost:27017`) and `DB_NAME`. The race operation journal uses single-document atomic writes with MongoDB journaling enabled, so a replica set is unnecessary. The normal `bun install --frozen-lockfile`, `bun run start` and Docker image work unchanged. The startup process creates race indexes automatically.

Original 2D horses and track are drawn with the existing `@napi-rs/canvas` and bundled DejaVu fonts in a separate Bun child process. FFmpeg (`ffmpeg-static`, already used by the casino) encodes the frames to muted H.264 MP4 with `yuv420p` and `faststart`. Baileys sends this with `gifPlayback` for WhatsApp's GIF-style animation, which provides better compression than a traditional animated GIF. The renderer limits workers, time and output size, removes all temporary files on completion/failure and sweeps abandoned temporary directories after 24 hours. Odds calibration also runs off the main bot thread.

#### Preview and tests

```bash
bun run race:preview                  # artifacts/race-preview/race.mp4 and sample PNGs
bun run race:preview /tmp/race-demo    # alternate output directory
bun test src/core/casino/race          # pure engine, 98,000+ simulated races, lifecycle and command integration
bunx tsc --noEmit
bun test
```

The normal test suite runs without a database, network or WhatsApp. For an additional real database integration check, start an isolated local standalone instance (e.g. MongoDB 7):

```bash
mkdir -p /tmp/stark-race-db
mongod --dbpath /tmp/stark-race-db --bind_ip localhost --port 27018
# In another terminal:
RACE_TEST_MONGODB_URI='mongodb://localhost:27018' bun run race:integration
```

The optional script creates a randomly named disposable database, checks simultaneous starts/bets, interrupted writes, JID migration, settlement retries, group purge and notification fallback with fictitious users, then drops that database. It never uses the configured production database. Preview artifacts are ignored by Git.

## 🧱 Architecture

```
src/
├── main.ts                        # Entry point
├── bootstrap.ts                   # App wiring: DB, command config seeding, WhatsApp client, schedulers
├── application.container.ts      # Service and adapter bindings
├── framework/                     # Constructor injection, tokens, service/command decorators
├── commands/
│   ├── command.interface.ts       # CommandHandler contract (requiresAdmin, requiresOwner, requiresCasino, locked)
│   ├── commands.enum.ts           # Command string constants
│   ├── command.registry.ts        # Decorated command classes and legacy handler instances
│   ├── handle-command.ts          # Parses incoming text, applies config/role gates, dispatches
│   ├── casino/                    # /casino, /cf, /sb, /r, /bj, /race
│   ├── config/                    # /groupconfig, /globaldisable, /globalenable, /setmessage, /setsummaryprompt
│   ├── economy/                   # /balance, /pay, /payday, /shop
│   ├── games/                     # /fish, /anvil, /inventory, /trade, /give
│   ├── moderation/                # /approve, /reject, /ban, /mute, /mimic, /purge, /reset (+ un- variants)
│   └── utility/                   # /help, /ping, /top, /find, /job, /hp, /player, /attack, /drink, /drug,
│                                  # /ia, /invoke, /sticker, /quote and /q
├── core/
│   ├── casino/                    # Sic Bo, roulette, coinflip, blackjack, horse races: rules, payouts, machines, media
│   ├── games/fishing/             # Rods, loot, XP, anvil pricing, cooldowns
│   ├── player/                    # HP/regen, attack, catalogs (weapons, potions, drugs, luxuries), rank rewards
│   ├── menus/                     # /help sections and game topics, shop menus
│   ├── quote/                     # Quote Stickers: options, Baileys extractor, layout, canvas renderer, WebP
│   ├── schedulers/                # Daily rank rewards, weekly AI summary, persistent horse race polling
│   ├── summary/                   # LLM providers (Gemini / OpenAI / OpenAI-compatible) and summary service
│   └── whatsapp/
│       ├── client.ts              # Baileys socket lifecycle (connect/reconnect)
│       ├── handlers/              # connection, messages.upsert, groups.upsert, group-participants.update
│       ├── send-message.ts        # Outbound helpers (text, image, sticker, GIF, buttons, reactions)
│       ├── call-manager.ts        # Voice calls for /invoke
│       ├── admin-sync.ts          # Admin sync on connect
│       └── message-cache.ts       # In-memory names / send times for /q
├── database/
│   ├── mongo.ts                   # Lazily-initialized Mongo client/db
│   ├── models/                    # Typed collection accessors
│   ├── services/                  # Users, groups, wallets, casino bank, command config, summaries (+ tests)
│   └── interfaces/
└── shared/utils/
    ├── jid.ts                       # WhatsApp JID parsing helpers
    ├── owner.ts                     # OWNER_WHATSAPP_IDS parsing/lookup
    ├── env.ts                       # Dev/prod group isolation
    ├── pendingConfirmationStore.ts  # In-memory, TTL'd state for /purge, /reset, /trade and /sticker (expired entries are swept on every write)
    └── logger.ts                    # Leveled, namespaced logger
```

### Constructor injection and command decorators

New services can use the small framework in `src/framework/`. Class decorators declare constructor dependencies explicitly and the application container creates one lazy instance of each registered dependency. Use a `Token<T>` when a dependency is an interface or a function. This works with standard TypeScript decorators in Bun and does not require reflection metadata or an external DI library.

```ts
@Service()
class GreetingService {
  greet(): string {
    return "Hola";
  }
}

@Command({ command: "/greet", description: "Say hello" }, GreetingService, TEXT_SENDER)
class GreetingCommand extends BaseCommand {
  constructor(
    private readonly greetings: GreetingService,
    private readonly send: TextSender,
  ) {
    super();
  }

  override async execute(_message: string, group: string): Promise<void> {
    await this.send(group, this.greetings.greet());
  }
}
```

Add the command class to `command.registry.ts`, the command string to `commands.enum.ts`, and its help entry. `resolveCommands` combines decorated classes with existing command instances and rejects duplicate names. `@Command` supports the existing `requiresAdmin`, `requiresOwner`, `requiresCasino` and `locked` metadata, interpreted by `HandleCommand`.

Use `application.container.ts` to bind concrete services and interface tokens. For example, `RACE_STORE` resolves to `MongoRaceStore`, and commands, the race scheduler and cleanup all use the same `RaceService` instance. WhatsApp callbacks are bound at the transport edge in `whatsapp.bindings.ts`. Business modules receive dependencies through constructors. They can be instantiated directly with fake dependencies in tests. Existing command handlers remain compatible and can be migrated progressively when they are touched.

## 📦 Prerequisites

- [Bun](https://bun.com/) v1.3+
- A MongoDB instance (local or hosted — e.g. MongoDB Atlas free tier), unless running via Docker Compose (see below)
- A WhatsApp account to link as the bot
- [yt-dlp](https://github.com/yt-dlp/yt-dlp) on `PATH` (or `YT_DLP_PATH`) so `/sticker` can turn public Instagram/Facebook/YouTube/TikTok links into stickers. The Docker image installs it.

## 🔧 Installation

```bash
git clone https://github.com/MacheroKiller/stark-bot.git
cd stark-bot
bun install
```

## 🔑 Configuration

Copy `.env.example` to `.env` and fill in your values:

```bash
cp .env.example .env
```

```env
DB_URI=mongodb://localhost:27017
DB_NAME=stark_bot
WHATSAPP_SESSION_ID=stark-session
LOG_LEVEL=info
OWNER_WHATSAPP_IDS=573000000000@s.whatsapp.net
BOT_ENV=production
DEV_ALLOWED_GROUP_JIDS=
```

`OWNER_WHATSAPP_IDS` accepts a comma-separated list. `DEV_ALLOWED_GROUP_JIDS` only matters when `BOT_ENV=development` — leave it empty in production.

Optional, for the weekly summary and `/ia`:

```env
AI_PROVIDER=gemini            # gemini | openai | openai-compatible
AI_API_KEY=
AI_MODEL=
AI_BASE_URL=                  # only for openai-compatible (Groq, OpenRouter, Ollama, …)
WEEKLY_SUMMARY_ENABLED=true   # false = scheduler off
```

Optional, to scan the pairing QR from a browser (see [Pairing from a browser](#pairing-from-a-browser)):

```env
QR_PAGE_TOKEN=                # long random secret; empty = page off, no port opened
PORT=3000                     # Railway sets it for you
```

Legacy `GEMINI_API_KEY` / `GEMINI_MODEL` still work. Test a summary without WhatsApp (dry run, saved to Mongo, nothing sent): `bun run src/scripts/run-weekly-summary.ts [groupJid]`.

## 🚀 Running the bot

### Locally

```bash
bun run start
```

`/sticker` can also reply to a public Instagram, Facebook, YouTube or TikTok link. That path needs `yt-dlp` installed locally (`YT_DLP_PATH` overrides the binary). Docker already includes it.

On first run, a QR code is printed to the terminal — scan it from WhatsApp (**Linked Devices → Link a Device**) to authenticate. The session is then persisted under `auth/<WHATSAPP_SESSION_ID>/`, so you won't need to re-scan on subsequent runs unless the session is invalidated.

### With Docker

```bash
docker compose up -d
```

This builds and starts the bot container (MongoDB is not included: point `DB_URI` at your own instance, e.g. MongoDB Atlas). The WhatsApp session is kept in `./auth`. Check logs for the QR code on first run:

```bash
docker compose logs -f
```

### Pairing from a browser

With `QR_PAGE_TOKEN` set, the bot serves the current QR at `GET /qr`, so you can link it from a browser instead of opening `auth/qr.png` or reading the logs:

1. Set `QR_PAGE_TOKEN` to a long random value (e.g. `openssl rand -hex 32`).
2. Open `http://localhost:3000/qr` (on Railway, the service's public domain + `/qr`). The browser asks for a username and password: any username, and the token as the password.
3. Scan it from WhatsApp (**Linked Devices → Link a Device**). The page reloads every 5 s with the newest QR and shows ✅ once the bot is linked.

The QR is rendered on the server (no third-party QR service) and only kept in memory. Treat the token like a password: whoever scans the QR links the bot to *their* WhatsApp account. `GET /health` is public and answers `ok`. With Docker Compose, publish the port (`ports: ["3000:3000"]`) to reach it from the host.

## 🧪 Code quality and tests

```bash
bun run lint          # ESLint
bun run lint:fix      # apply safe ESLint fixes
bun run format        # Prettier for TypeScript source and tooling config
bun run format:check  # verify formatting
bun run typecheck     # TypeScript
bun test
```

ESLint enforces TypeScript correctness rules and type-only imports. Prettier handles formatting. `src/framework/` and the race module also reject explicit `any`, while legacy integrations and test doubles can be migrated incrementally.

Tests are colocated with the code they cover (e.g. `user.service.ts` next to `user.service.test.ts`). Current coverage:

- Database services (`UserService` for membership and ranking; `PlayerService`, `CombatService`, `InventoryService` and `FishingService` for player state; `GroupService`, `GlobalCommandConfigService`, `WalletService`, `CasinoBankService`)
- Command dispatch (`handle-command.test.ts`), including global config, per-group overrides, and owner/admin resolution
- Shared utilities (`jid.test.ts`, `owner.test.ts`, `env.test.ts`, `pendingConfirmationStore.test.ts`, retry, currency, text, cache, semaphore)
- Horse races (simulation, probability calibration, rendering snapshots, atomic effects, concurrent players/groups and interrupted-write recovery)
- Casino (bets, payouts, wheel, dice, blackjack hands, cooldowns, malfunction/revenge), player (attack, catalogs, HP regen, drug buffs, rank rewards), fishing (engine, XP, cooldown, anvil pricing, inventory) and the LLM providers
- Command handlers for `/help`, `/hp`, `/player`, `/attack`, `/drink`, `/drug`, `/shop`, `/fish`, `/anvil`, `/inventory`, `/trade`, `/give`, `/bj`
- Quote Stickers (`src/core/quote/*.test.ts`, `quote.command.test.ts`): option parsing, Baileys extraction (JID/LID, missing name/avatar/time, view-once, images, nested replies) with mocked deps, formatting and line layout, rendering (themes, transparency, avatar, anonymous), WebP size/dimensions, avatar SSRF guard and cache, concurrency, and `/sticker` compatibility

The raw Baileys event listeners are left untested — they're thin orchestration over already-tested services.

CI on GitHub Actions checks ESLint, Prettier formatting, TypeScript and the Bun test suite on pushes and pull requests to `main`.

## 📍 Roadmap

- [x] **Dockerfile** for containerized deployment
- [x] **`.env.example`** template
- [x] **Unit tests** (`bun test`) for database services, command dispatch, and shared utilities
- [x] **Admin role management** (sync on join and promote/demote, cascade delete on removal)
- [x] **Deploy to Railway** to keep the bot running 24/7
- [x] **`/help` command**, now dynamic based on global/per-group config and requester role
- [x] **Group allowlist** — pending/approved/rejected, owner approval via DM
- [x] **Per-group and global command configuration** (`/groupconfig`, `/globaldisable`, `/globalenable`)
- [x] **Safe `/purge` and `/reset`** — two-step confirmation, DM-only responses, purge cooldown after reset
- [x] **Dev/prod isolation** so a local bot instance can't respond in production groups
- [ ] Unit tests for the remaining command handlers (moderation, casino tables)
- [ ] `sendMessageToGroup` should report send failures back to the caller instead of only logging them
- [ ] Centralized environment validation at startup instead of failing on first DB access
- [ ] **Funas/history system** — per-group moderation log (`/addfuna`, `/funa`), designed but not yet implemented
- [x] **LLM integration** — opt-in weekly AI summary per group (14-day message retention) and owner `/ia`
- [x] **Economy, casino, player system and fishing**
- [x] **Stickers** — image/video (with sound) and Quote Stickers (`/q`)
- [ ] **Admin dashboard** — a small web frontend over the same backend/MongoDB, with WhatsApp-verified login (a one-time code sent to the admin's own chat), for managing groups and command config without touching the database directly

## 🧰 Built with

- [Bun](https://bun.com/) — JavaScript runtime and test runner
- [Baileys](https://github.com/WhiskeySockets/Baileys) — WhatsApp Web API client
- [MongoDB](https://www.mongodb.com/) (native driver, no ORM)
- [Pino](https://getpino.io/) — used internally by Baileys for its own logging
- [Docker](https://www.docker.com/) — containerized deployment
- [@napi-rs/canvas](https://github.com/Brooooooklyn/canvas) (Skia) — quote sticker rendering; [sharp](https://sharp.pixelplumbing.com/) — image processing and WebP

## 📄 License

MIT — see [LICENSE](LICENSE).

<div align="center">

<img src="https://capsule-render.vercel.app/api?type=waving&color=0:b3001b,100:0d0d0d&height=100&section=footer" width="100%" alt="footer"/>

</div>
