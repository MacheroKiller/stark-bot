import { jidUser } from "../../../shared/utils/jid/jid";
import { RACE_CONFIG } from "./race.config";
import { racePayout } from "./race.engine";
import type { Race, RaceBet } from "./race.types";

const coins = (amount: number) => `${amount.toLocaleString("es-CO")} monedas`;
const labels = {
  CREATED: "Preparando",
  BETTING: "Apuestas abiertas",
  LOCKED: "Apuestas cerradas",
  RUNNING: "En carrera",
  SETTLING: "Repartiendo premios",
  COMPLETED: "Finalizada",
  CANCELLED: "Cancelada",
};

export const RACE_HELP = [
  "🏇 *Carreras de caballos*",
  "`/race` — iniciá una carrera o consultá la actual",
  "`/race bet 3 100` — apostá al caballo 3 con 100 monedas o cambiá tu apuesta",
  "`/race status` — estado y tiempo restante",
  "`/race horses` — caballos y estadísticas",
  "`/race mybet` — tu apuesta",
  "`/race cancel` — recuperá tu apuesta antes del cierre",
  "`/race history` — últimas carreras del grupo",
  "`/race stats` — tus estadísticas e historial reciente",
  `Una apuesta por persona, entre ${coins(RACE_CONFIG.minBet)} y ${coins(RACE_CONFIG.maxBet)}. El multiplicador incluye la apuesta original. Solo monedas virtuales.`,
].join("\n");

export function formatRaceHorses(race: Race, detailed = false): string {
  return race.horses
    .map((h) => {
      const title = `${h.number}. ${h.emoji} *${h.name}* — x${h.multiplier.toFixed(1)} · ${(h.probability * 100).toFixed(1)}%`;
      return detailed
        ? `${title}\n   Vel. ${h.speed}/10 · Res. ${h.stamina}/10 · Acel. ${h.acceleration}/10 · Cons. ${h.consistency}/10`
        : title;
    })
    .join("\n");
}

export function formatRaceStatus(
  race: Race,
  now: Date,
  created = false,
): string {
  const seconds = Math.max(
    0,
    Math.ceil((race.closesAt.getTime() - now.getTime()) / 1000),
  );
  const betting = race.state === "BETTING" && seconds > 0;
  return [
    created
      ? "🏇 *¡Comienza una nueva carrera!*"
      : `🏇 *${race.state === "BETTING" && !betting ? labels.LOCKED : labels[race.state]}*`,
    betting
      ? `⏳ Apuestas durante ${seconds} s.`
      : "🔒 Las apuestas están cerradas.",
    `👥 ${race.bets.length} participantes · ${coins(race.bets.reduce((total, bet) => total + bet.amount, 0))}`,
    ...(race.pending
      ? [
          "⏳ Hay una operación de monedas pendiente. Se completará automáticamente.",
        ]
      : []),
    "",
    formatRaceHorses(race),
    "",
    ...(betting
      ? [
          "Apostá con `/race bet 3 100`",
          "Consultá `/race mybet` o `/race horses`.",
        ]
      : []),
    "Más ayuda: `/race help`",
  ].join("\n");
}

export function formatRaceBet(
  race: Race,
  bet: RaceBet,
  personal = false,
): string {
  const horse = race.horses.find((h) => h.number === bet.horse)!;
  return [
    personal ? "🏇 *Tu apuesta*" : "✅ *Apuesta registrada*",
    `${horse.emoji} ${horse.name} (#${horse.number})`,
    `🪙 ${coins(bet.amount)}`,
    `🏆 Recompensa potencial: ${coins(racePayout(bet.amount, horse))} (incluye la apuesta).`,
    race.state === "BETTING" && new Date() < race.closesAt
      ? "Podés cambiarla o usar `/race cancel` antes del cierre."
      : "Las apuestas están cerradas.",
  ].join("\n");
}

export function formatRaceClosing(race: Race): string {
  return `🔒 *¡Apuestas cerradas!*\n👥 ${race.bets.length} participantes · ${coins(race.bets.reduce((total, bet) => total + bet.amount, 0))}\n¡Que comience la carrera!`;
}

export function formatRaceResult(race: Race): {
  text: string;
  mentions: string[];
} {
  if (race.state === "CANCELLED")
    return {
      text: "↩️ *Carrera cancelada.* Las apuestas fueron devueltas.",
      mentions: [],
    };
  const winners = race.bets.filter((bet) => (bet.payout ?? 0) > 0);
  const podium = race.result!.finish.map(
    (f, i) =>
      `${["🥇", "🥈", "🥉"][i] ?? `${i + 1}.`} ${race.horses.find((h) => h.number === f.number)!.name} · ${f.time.toFixed(2)} s`,
  );
  const shown = winners.slice(0, RACE_CONFIG.maxWinnersInMessage);
  return {
    text: [
      "🏁 *¡Tenemos un ganador!*",
      ...podium,
      "",
      winners.length
        ? "🏆 *Premios abonados* (incluyen la apuesta)"
        : "No hubo apuestas ganadoras.",
      ...shown.map((bet) => `@${jidUser(bet.userJid)}: +${coins(bet.payout!)}`),
      ...(winners.length > shown.length
        ? [`Y ${winners.length - shown.length} más. Consultá /race stats.`]
        : []),
      "¡Gracias por participar!",
    ].join("\n"),
    mentions: shown.map((bet) => bet.userJid),
  };
}

export function formatRaceHistory(races: Race[]): string {
  if (!races.length)
    return "Todavía no hay carreras finalizadas en este grupo.";
  return [
    "🏁 *Últimas carreras*",
    ...races
      .slice(0, RACE_CONFIG.historyLimit)
      .map(
        (race) =>
          `${race.completedAt!.toLocaleDateString("es-CO", { timeZone: "America/Bogota" })} · ${race.horses.find((h) => h.number === race.result!.finish[0]!.number)!.name} · ${race.bets.length} participantes`,
      ),
  ].join("\n");
}

export function formatRaceStats(races: Race[], user: string): string {
  const entries = races.flatMap((race) => {
    const bets = race.bets.filter((bet) => bet.userJid === user);
    if (!bets.length) return [];
    return [
      {
        race,
        bet: {
          ...bets[0]!,
          payout: bets.reduce((total, bet) => total + (bet.payout ?? 0), 0),
        },
      },
    ];
  });
  const favorites = new Map<string, number>();
  let wins = 0,
    bestStreak = 0,
    streak = 0,
    rewards = 0;
  for (const { race, bet } of [...entries].reverse()) {
    const name = race.horses.find((h) => h.number === bet.horse)!.name;
    favorites.set(name, (favorites.get(name) ?? 0) + 1);
    if (bet.payout) {
      wins++;
      streak++;
      rewards += bet.payout;
      bestStreak = Math.max(bestStreak, streak);
    } else streak = 0;
  }
  const favorite = [...favorites].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "—";
  return [
    "🏇 *Tus estadísticas de carreras*",
    `Últimos ${RACE_CONFIG.historyDays} días`,
    `Carreras: ${entries.length} · Victorias: ${wins} · Derrotas: ${entries.length - wins}`,
    `Caballo favorito: ${favorite}`,
    `Premios recibidos: ${coins(rewards)}`,
    `Mejor racha: ${bestStreak}`,
    "",
    "*Historial reciente*",
    ...entries
      .slice(0, RACE_CONFIG.historyLimit)
      .map(
        ({ race, bet }) =>
          `${race.horses.find((h) => h.number === bet.horse)!.name} · ${bet.payout ? `🏆 ${coins(bet.payout)}` : "Sin premio"}`,
      ),
  ].join("\n");
}
