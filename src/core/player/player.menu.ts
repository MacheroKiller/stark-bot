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
    "• `/shop drug` — ver drogas",
    "• `/shop buy drug <1-4>` — comprar droga",
    "• `/drug <1-4>` — usar droga",
    "• `/shop sword` — niveles de espadas",
    "• `/shop buy sword <nivel> <n>` — comprar (orden progresivo)",
    "• `/shop luxury` — lujos (dinero que no se roba)",
    "• `/shop buy luxury <categoria> <n>` — comprar (uno de cada uno)",
    "• `/shop sell luxury <categoria> <n>` — vender (90%)",
    "",
    "📜 *Help*",
    "• `/player help` — this menu",
  ].join("\n");
}
