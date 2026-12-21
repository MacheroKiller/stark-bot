/**
 * Casino help copy for WhatsApp text commands.
 * Keep strings here so future games plug in without bloating CasinoCommand.
 */

import { formatCopCurrency } from "../../shared/utils/currency/format-cop";
import {
  joinMenu,
  menuCommand,
  menuFooter,
  menuHeading,
  menuTitle,
} from "../menus/menu-format";

export function buildCasinoGamesMenu(): string {
  return joinMenu([
    menuTitle("Casino"),
    [
      menuHeading("Juegos"),
      menuCommand("/sic bo rules", "Sic Bo"),
      menuCommand("/roulette rules", "Ruleta"),
      menuCommand("/coinflip rules", "Coinflip"),
      menuCommand("/blackjack rules", "Blackjack"),
      menuCommand("/race help", "Carreras de caballos"),
    ],
    [
      menuHeading("Apuestas"),
      menuCommand("/cf head|tail <amount>", "tirar la moneda"),
      menuCommand("/sb <bet> <amount>", "apostar en Sic Bo"),
      menuCommand("/r <bet> <amount>", "apostar en ruleta"),
      menuCommand("/bj <amount>", "entrar a blackjack"),
      menuCommand("/race", "iniciar o consultar una carrera"),
    ],
    [
      menuHeading("Dinero"),
      menuCommand("/balance", "tu saldo"),
      menuCommand("/balance @user", "saldo de otro jugador"),
      menuCommand("/payday", `cobrar ${formatCopCurrency(500)} una vez al día`),
    ],
    [
      menuHeading("Venganza de la casa"),
      "Si ganas *3* o más veces seguidas, el casino puede quitarte *1–30%* del saldo.",
      "Tusi (`/drug 2`) te protege de esa venganza durante 2 min.",
    ],
    menuFooter(
      "Más ayuda: `/help casino`",
      "Volver: `/help`",
    ),
  ]);
}

export function buildCoinflipHelp(): string {
  return joinMenu([
    menuTitle("Coinflip"),
    "Siempre disponible con el casino activo. Un tiro cada *15 segundos* por jugador.",
    [
      menuHeading("Comandos"),
      menuCommand("/cf head|tail <amount>", "ejemplo: `/cf head 10`"),
    ],
    [
      menuHeading("Reglas"),
      "Moneda justa. Elige *head* o *tail*.",
    ],
    [
      menuHeading("Pagos"),
      "Si aciertas, paga *1:1* (vuelve la apuesta y la ganancia).",
    ],
    menuFooter("Volver: `/casino rules`"),
  ]);
}

export function buildRouletteHelp(): string {
  return joinMenu([
    menuTitle("Ruleta"),
    "Ruleta europea, del *0* al *36*.",
    "Un admin abre la mesa con `/casino roulette enable`.",
    "Apuestas abiertas *30 s*, luego *10 s* de cierre. Se pausa tras *1 min* sin apuestas; `/r` la reanuda.",
    [
      menuHeading("Comandos"),
      "_Solo con la mesa abierta y las apuestas en curso._",
      menuCommand("/r <numbers...> <amount>", "ejemplo: `/r 34 31 20 22 10`"),
      menuCommand("/r red|black <amount>", "ejemplo: `/r red 25`"),
      menuCommand("/r even|odd <amount>", "ejemplo: `/r odd 10`"),
      "Una apuesta por jugador y ronda. En números, la cantidad es *por número*.",
    ],
    [
      menuHeading("Reglas"),
      "*straight* — cada casilla listada",
      "*red* / *black* — color; se pierde con *0*",
      "*even* / *odd* — par o impar; se pierde con *0*",
    ],
    [
      menuHeading("Pagos"),
      "*straight* paga *35:1*",
      "*red* / *black* paga *1:1*",
      "*even* / *odd* paga *1:1*",
    ],
    menuFooter("Volver: `/casino rules`"),
  ]);
}

export function buildSicBoHelp(): string {
  return joinMenu([
    menuTitle("Sic Bo"),
    "Un admin abre la mesa con `/casino sic bo enable`.",
    "Apuestas abiertas *30 s*, luego *10 s* de cierre. Se pausa tras *1 min* sin apuestas; `/sb` la reanuda.",
    [
      menuHeading("Comandos"),
      "_Solo con la mesa abierta y las apuestas en curso._",
      menuCommand("/sb small|big|odd|even <amount>", "apuesta simple"),
      menuCommand("/sb single|double|triple <1-6> <amount>", "por cara"),
      menuCommand("/sb total <4-17> <amount>", "suma exacta"),
      "Una apuesta por jugador y ronda. La cantidad debe ser mayor que *0*.",
    ],
    [
      menuHeading("Reglas"),
      "*small* — suma 4–10; se pierde con cualquier triple",
      "*big* — suma 11–17; se pierde con cualquier triple",
      "*odd* / *even* — según la suma; se pierde con cualquier triple",
      "*single* — la cara sale en 1, 2 o 3 dados",
      "*double* — la cara sale en al menos 2 dados",
      "*triple* — triple concreto",
      "*total* — suma exacta",
    ],
    [
      menuHeading("Pagos"),
      "*small* / *big* / *odd* / *even* pagan *1:1*",
      "*single* paga *1:1* / *2:1* / *12:1*",
      "*double* paga *11:1*",
      "*triple* paga *180:1*",
      "*total*:",
      "4 o 17 · *62:1*",
      "5 o 16 · *31:1*",
      "6 o 15 · *18:1*",
      "7 o 14 · *12:1*",
      "8 o 13 · *8:1*",
      "9 o 12 · *7:1*",
      "10 o 11 · *6:1*",
    ],
    menuFooter("Volver: `/casino rules`"),
  ]);
}

export function buildBlackjackHelp(): string {
  return joinMenu([
    menuTitle("Blackjack"),
    "Un admin abre la mesa con `/casino blackjack enable`.",
    "Las apuestas cierran *15 s* después de la última entrada.",
    [
      menuHeading("Comandos"),
      menuCommand("/bj <amount>", "entrar a la ronda, ejemplo: `/bj 100`"),
      menuCommand("/bj hit", "pedir otra carta en tu turno"),
      menuCommand("/bj stand", "quedarte en tu turno"),
      "En tu turno también puedes usar los botones *Pedir carta* y *Quedarme*.",
      "Una mano por jugador y ronda. La cantidad debe ser mayor que *0*.",
    ],
    [
      menuHeading("Reglas"),
      "Cada jugador recibe 2 cartas. La mesa muestra una carta boca abajo y otra boca arriba.",
      "En tu turno puedes pedir carta o quedarte. Si no respondes en 15 segundos, te quedas.",
      "Pasarte de *21* pierde la mano.",
      "La mesa pide carta con *16* o menos y se planta en *17* o más.",
      "El as vale *11* o *1*.",
    ],
    [
      menuHeading("Pagos"),
      "Blackjack natural paga *3:2*.",
      "Una victoria normal paga *1:1*.",
      "Un empate devuelve la apuesta.",
      "Si la mesa tiene blackjack natural, solo empata quien también lo tenga.",
    ],
    menuFooter("Volver: `/casino rules`"),
  ]);
}
