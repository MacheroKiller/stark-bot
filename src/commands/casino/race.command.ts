import type { proto } from "baileys";
import {
  formatRaceBet,
  formatRaceHistory,
  formatRaceHorses,
  RACE_HELP,
  formatRaceStatus,
  formatRaceStats,
} from "../../core/casino/race/race";
import { RaceService } from "../../core/casino/race/race.service";
import { normalizeUserJid } from "../../shared/utils/jid/jid";
import logger from "../../shared/utils/logger/logger";
import { Commands } from "../commands.enum";
import { BaseCommand, Command } from "../../framework/command";
import {
  TEXT_SENDER,
  type TextSender,
} from "../../core/whatsapp/whatsapp.tokens";
import { requireGroup } from "../shared/require-group";

@Command(
  {
    command: Commands.RACE,
    description: "Horse races: /race help",
    requiresCasino: true,
  },
  RaceService,
  TEXT_SENDER,
)
export class RaceCommand extends BaseCommand {
  constructor(
    private readonly raceService: RaceService,
    private readonly send: TextSender,
  ) {
    super();
  }

  override async execute(
    message: string,
    group: string,
    sender: string,
    msg?: proto.IWebMessageInfo,
  ): Promise<void> {
    if (!(await requireGroup(group, RACE_HELP, this.send))) return;
    if (msg?.key?.remoteJid && msg.key.remoteJid !== group) return;
    const user = normalizeUserJid(sender);
    const [, action = "", ...args] = message.trim().toLowerCase().split(/\s+/);
    const id = msg?.key?.id;
    const timestamp = Number(msg?.messageTimestamp ?? 0);
    const sentAt =
      Number.isFinite(timestamp) && timestamp > 0
        ? new Date(timestamp * 1000)
        : undefined;
    try {
      let response: string;
      if (action === "help" && !args.length) response = RACE_HELP;
      else if (action === "history" && !args.length)
        response = formatRaceHistory(
          await this.raceService.store.history(group),
        );
      else if (action === "stats" && !args.length)
        response = formatRaceStats(
          await this.raceService.store.history(group, user),
          user,
        );
      else if (["status", "horses", "mybet"].includes(action) && !args.length) {
        const race = await this.raceService.store.active(group);
        if (!race)
          response =
            "No hay una carrera activa. Escribí `/race` para iniciar una.";
        else if (action === "horses")
          response = `🏇 *Caballos*\n${formatRaceHorses(race, true)}\n${race.state === "BETTING" && new Date() < race.closesAt ? "Para apostar: /race bet 3 100" : "Las apuestas están cerradas."}`;
        else if (action === "mybet") {
          const bet = race.bets.find((b) => b.userJid === user);
          response = bet
            ? formatRaceBet(race, bet, true)
            : race.state === "BETTING" && new Date() < race.closesAt
              ? "No tenés una apuesta. Podés participar con `/race bet 3 100`."
              : "No tenés una apuesta en esta carrera. Las apuestas están cerradas.";
        } else response = formatRaceStatus(race, new Date());
      } else if (!id)
        response = "⚠️ No pude identificar el mensaje. Probá de nuevo.";
      else if (action === "" && !args.length) {
        const result = await this.raceService.start(group, id);
        response =
          result.message ??
          formatRaceStatus(result.race!, new Date(), result.created);
      } else if (
        action === "bet" &&
        args.length === 2 &&
        args.every((arg) => /^\d+$/.test(arg))
      ) {
        const result = await this.raceService.bet(
          group,
          user,
          id,
          Number(args[0]),
          Number(args[1]),
          sentAt,
        );
        response = result.message ?? formatRaceBet(result.race!, result.bet!);
      } else if (action === "cancel" && !args.length) {
        const result = await this.raceService.cancel(group, user, id, sentAt);
        response = result.message!;
      } else response = RACE_HELP;
      await this.send(group, response);
    } catch (error) {
      logger.error("[Race] Command failed", {
        error: error instanceof Error ? error.name : "unknown",
      });
      const unsupported = (error as { code?: number }).code === 20;
      await this.send(
        group,
        unsupported
          ? "⚠️ Las carreras necesitan MongoDB con transacciones habilitadas. Avisale al administrador del bot."
          : "⚠️ No pude procesar la carrera. Consultá `/race status` y probá de nuevo.",
      );
    }
  }
}
