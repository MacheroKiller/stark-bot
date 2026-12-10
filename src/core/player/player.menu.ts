/**
 * Player help copy for WhatsApp text commands.
 * Keep strings here so future player features plug in without bloating PlayerCommand.
 */

import {
  joinMenu,
  menuCommand,
  menuFooter,
  menuHeading,
  menuTitle,
} from "../menus/menu-format";

export function buildPlayerHelp(): string {
  return joinMenu([
    menuTitle("Jugador"),
    [
      menuHeading("Estado"),
      menuCommand("/hp me", "tu vida"),
      menuCommand("/hp @user", "vida de otro jugador"),
    ],
    [
      menuHeading("Combate"),
      menuCommand("/attack @user", "atacar con la espada en la mano"),
      "Si deja a alguien sin vida, roba todo su dinero. Esa vida se regenera hasta el siguiente día.",
    ],
    [
      menuHeading("Bolsa"),
      menuCommand("/drink <1-5>", "beber un licor"),
      menuCommand("/drug <1-4>", "usar una droga"),
    ],
    [
      menuHeading("Tienda"),
      menuCommand("/shop", "bebidas, drogas, espadas y lujos"),
    ],
    menuFooter(
      "Más ayuda: `/help player`",
      "Volver: `/help`",
    ),
  ]);
}
