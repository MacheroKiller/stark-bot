/**
 * Player help copy for WhatsApp text commands.
 * Keep strings here so future player features plug in without bloating PlayerCommand.
 */

export function buildPlayerHelp(): string {
  return [
    "❤️ *Player*",
    "",
    "🧍 *Status*",
    "• `/hp me` — your HP",
    "• `/hp @user` — another player's HP",
    "",
    "⚔️ *Combat*",
    "• `/attack @user` — atacar (requiere espada en la mano)",
    "",
    "🛒 *Shop*",
    "• `/shop` — bebidas, drogas y espadas",
    "• `/shop drink` — licores curativos",
    "• `/shop buy drink <1-5>` — comprar licor",
    "• `/drink <1-5>` — beber / curar",
    "• `/shop drug` — drogas (efectos 2 min)",
    "• `/shop buy drug <1-3>` — comprar droga",
    "• `/drug <1-3>` — usar droga",
    "• `/shop sword` — niveles de espadas",
    "• `/shop buy sword <nivel> <n>` — comprar (orden progresivo)",
    "",
    "📜 *Help*",
    "• `/player help` — this menu",
  ].join("\n");
}
