/**
 * Casino help copy for WhatsApp text commands.
 * Keep strings here so future games plug in without bloating CasinoCommand.
 */

export function buildCasinoGamesMenu(): string {
  return [
    "🎰 *Casino*",
    "",
    "🎮 *Games*",
    "1️⃣ `/sic bo rules` — Sic Bo 🎲",
    "2️⃣ `/roulette rules` — Roulette 🎡",
    "",
    "💵 *General*",
    "• `/cf head|tail <amount>` — Coinflip 🪙 (always on · 15s cooldown)",
    "• `/payday` — claim *200* once per day",
    "• `/balance` — your wallet",
    "• `/balance top` — top 3 richest",
    "",
    "🏦 *House revenge*",
    "• Win *3+* times in a row and the casino may take *1–30%* of your balance",
    "• *Tusi* (`/drug 2`) te protege de esa venganza por 2 min",
    "",
    "👑 *Owner*",
    "• `/casino enable` | `/casino disable`",
  ].join("\n");
}

export function buildCoinflipHelp(): string {
  return [
    "🪙 *Coinflip*",
    "",
    "📌 Always available while casino is enabled (no table to start).",
    "⏱ One flip every *15 seconds* per player.",
    "",
    "🧍 *Players*",
    "• `/cf head|tail <amount>` — Example: `/cf head 10`",
    "",
    "📜 *Rules & payouts* _(to 1)_",
    "• Fair coin · call *head* or *tail*",
    "• Matching flip pays *1:1* (stake returned + profit)",
  ].join("\n");
}

export function buildRouletteHelp(): string {
  return [
    "🎡 *Roulette* _(European · 0–36)_",
    "",
    "🛠️ *Admin*",
    "• `/casino roulette enable` | `disable`",
    "  Start/stop the table (30s betting · 10s lock)",
    "  Pauses after *1 min* with no bets — `/r` resumes",
    "",
    "🧍 *Players*",
    "_(only while the table is running and betting is open)_",
    "• `/r <numbers...> <amount>` — Example: `/r 34 31 20 22 10`",
    "• `/r red|black <amount>` — Example: `/r red 25`",
    "• `/r even|odd <amount>` — Example: `/r odd 10`",
    "",
    "📌 One bet per player per round. Straight amount is *per number* (total = amount × count).",
    "",
    "📜 *Rules & payouts* _(to 1)_",
    "• *straight* `/r <0-36...> <amount>` — each listed pocket · pays *35:1* on the hit",
    "• *red* / *black* — pocket color (lose on *0*) · pays *1:1*",
    "• *even* / *odd* — parity (lose on *0*) · pays *1:1*",
  ].join("\n");
}

export function buildSicBoHelp(): string {
  return [
    "🎲 *Sic Bo*",
    "",
    "🛠️ *Admin*",
    "• `/casino sic bo enable` | `disable`",
    "  Start/stop the table (30s betting · 10s lock)",
    "  Pauses after *1 min* with no bets — `/sb` resumes",
    "",
    "🧍 *Players*",
    "_(only while the table is running and betting is open)_",
    "• `/sb small|big|odd|even <amount>`",
    "• `/sb single|double|triple <1-6> <amount>`",
    "• `/sb total <4-17> <amount>`",
    "",
    "📌 One bet per player per round. Amount must be greater than *0*.",
    "",
    "📜 *Rules & payouts* _(to 1)_",
    "• *small* — sum 4–10 (lose on any triple) · pays *1:1*",
    "• *big* — sum 11–17 (lose on any triple) · pays *1:1*",
    "• *odd* / *even* — by dice sum (lose on any triple) · pays *1:1*",
    "• *single* — face on 1 / 2 / 3 dice · pays *1:1* / *2:1* / *12:1*",
    "• *double* — face on at least 2 dice · pays *11:1*",
    "• *triple* — specific triple · pays *180:1*",
    "• *total* — exact sum:",
    "  4️⃣ or 1️⃣7️⃣ · *62:1*",
    "  5️⃣ or 1️⃣6️⃣ · *31:1*",
    "  6️⃣ or 1️⃣5️⃣ · *18:1*",
    "  7️⃣ or 1️⃣4️⃣ · *12:1*",
    "  8️⃣ or 1️⃣3️⃣ · *8:1*",
    "  9️⃣ or 1️⃣2️⃣ · *7:1*",
    "  🔟 or 1️⃣1️⃣ · *6:1*",
  ].join("\n");
}
