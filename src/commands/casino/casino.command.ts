import type { proto } from "baileys";
import { formatCopCurrency } from "../../shared/utils/currency/format-cop";
import { buildCasinoGamesMenu } from "../../core/casino/casino.menu";
import { RaceService } from "../../core/casino/race/race.service";
import { drugBuffs } from "../../core/player/drug-buffs";
import {
  TEXT_SENDER,
  type TextSender,
} from "../../core/whatsapp/whatsapp.tokens";
import { CasinoBankService } from "../../database/services/CasinoBankService/casino-bank.service";
import { GroupService } from "../../database/services/GroupService/group.service";
import { Commands } from "../commands.enum";
import { BaseCommand, Command } from "../../framework/command";
import { requireGroup } from "../shared/require-group";

const USAGE = [
  "*Casino*",
  "",
  "`/casino rules` — índice de juegos",
  "",
  "Más ayuda: `/help casino`",
].join("\n");

@Command(
  {
    command: Commands.CASINO,
    description: "Casino: /casino rules para ver los juegos",
    requiresAdmin: true,
    locked: false,
  },
  RaceService,
  GroupService,
  CasinoBankService,
  TEXT_SENDER,
)
export class CasinoCommand extends BaseCommand {
  constructor(
    private readonly raceService: Pick<RaceService, "closeGroup">,
    private readonly groupService: GroupService,
    private readonly casinoBankService: CasinoBankService,
    private readonly send: TextSender,
  ) {
    super();
  }

  override async execute(
    message: string,
    groupSender: string,
    _userSender: string,
    _msgObj?: proto.IWebMessageInfo,
  ): Promise<void> {
    if (!(await requireGroup(groupSender, USAGE, this.send))) return;

    const parts = message
      .trim()
      .split(/\s+/)
      .slice(1)
      .map((p) => p.toLowerCase());

    if (parts.length === 1 && parts[0] === "rules") {
      await this.send(groupSender, buildCasinoGamesMenu());
      return;
    }

    if (parts.length === 1 && parts[0] === "balance") {
      await this.handleBalance(groupSender);
      return;
    }

    if (
      parts.length === 1 &&
      (parts[0] === "enable" || parts[0] === "disable")
    ) {
      await this.handleCasinoToggle(groupSender, parts[0] === "enable");
      return;
    }

    if (
      parts.length === 3 &&
      parts[0] === "sic" &&
      parts[1] === "bo" &&
      (parts[2] === "enable" || parts[2] === "disable")
    ) {
      await this.handleSicBoToggle(groupSender, parts[2] === "enable");
      return;
    }

    if (
      parts.length === 2 &&
      parts[0] === "roulette" &&
      (parts[1] === "enable" || parts[1] === "disable")
    ) {
      await this.handleRouletteToggle(groupSender, parts[1] === "enable");
      return;
    }

    if (
      parts.length === 2 &&
      parts[0] === "blackjack" &&
      (parts[1] === "enable" || parts[1] === "disable")
    ) {
      await this.handleBlackjackToggle(groupSender, parts[1] === "enable");
      return;
    }

    await this.send(groupSender, USAGE);
  }

  private async handleBalance(groupJid: string): Promise<void> {
    const bank = await this.casinoBankService.getOrCreate();
    await this.send(
      groupJid,
      [
        "🏦 *Casino balance*",
        `💰 *Bank:* ${formatCopCurrency(bank.balance)}`,
        `🎲 *Sic Bo:* ${formatCopCurrency(bank.games.sicBo.net)}`,
        `🎡 *Roulette:* ${formatCopCurrency(bank.games.roulette.net)}`,
        `🪙 *Coinflip:* ${formatCopCurrency(bank.games.coinflip?.net ?? 0)}`,
        `🃏 *Blackjack:* ${formatCopCurrency(bank.games.blackjack?.net ?? 0)}`,
        `🏇 *Carreras:* ${formatCopCurrency(bank.games.race?.net ?? 0)}`,
      ].join("\n"),
    );
  }

  private async handleCasinoToggle(
    groupJid: string,
    enabled: boolean,
  ): Promise<void> {
    const group = await this.groupService.findByWhatsappId(groupJid);
    if (!group) {
      await this.send(groupJid, "This group is not registered with the bot.");
      return;
    }

    if (group.casinoEnabled === enabled) {
      await this.send(
        groupJid,
        `Casino is already ${enabled ? "enabled" : "disabled"} in this group.`,
      );
      return;
    }

    if (enabled) {
      await this.groupService.setCasinoEnabled(groupJid, true);
      await this.send(groupJid, "🎰 Casino activado.");
      return;
    }

    await this.groupService.setCasinoEnabled(groupJid, false);
    drugBuffs.clearGroup(groupJid);
    const [{ sicBoMachine }, { rouletteMachine }, { blackjackMachine }] =
      await Promise.all([
        import("../../core/casino/sic-bo"),
        import("../../core/casino/roulette"),
        import("../../core/casino/blackjack"),
      ]);
    sicBoMachine.stop(groupJid);
    rouletteMachine.stop(groupJid);
    blackjackMachine.stop(groupJid);
    await this.raceService.closeGroup(groupJid);
    await this.send(groupJid, "Casino disabled in this group.");
  }

  private async handleSicBoToggle(
    groupJid: string,
    enabled: boolean,
  ): Promise<void> {
    const group = await this.groupService.findByWhatsappId(groupJid);
    if (!group) {
      await this.send(groupJid, "This group is not registered with the bot.");
      return;
    }

    if (!this.groupService.isCasinoEnabled(group)) {
      await this.send(
        groupJid,
        "Casino is not enabled in this group. Ask an admin to run /casino enable.",
      );
      return;
    }

    const { sicBoMachine } = await import("../../core/casino/sic-bo");

    if (enabled) {
      const started = sicBoMachine.start(groupJid);
      await this.send(
        groupJid,
        started
          ? "🎲 Sic Bo machine started (30s betting · 10s lock after No more bets)."
          : "Sic Bo machine is already running.",
      );
      return;
    }

    const stopped = sicBoMachine.stop(groupJid);
    await this.send(
      groupJid,
      stopped ? "Sic Bo machine stopped." : "Sic Bo machine is not running.",
    );
  }

  private async handleBlackjackToggle(
    groupJid: string,
    enabled: boolean,
  ): Promise<void> {
    const group = await this.groupService.findByWhatsappId(groupJid);
    if (!group) {
      await this.send(groupJid, "This group is not registered with the bot.");
      return;
    }

    if (!this.groupService.isCasinoEnabled(group)) {
      await this.send(
        groupJid,
        "Casino is not enabled in this group. Ask an admin to run /casino enable.",
      );
      return;
    }

    const { blackjackMachine } = await import("../../core/casino/blackjack");

    if (enabled) {
      const started = blackjackMachine.start(groupJid);
      await this.send(
        groupJid,
        started
          ? "🃏 Mesa de blackjack abierta. Entra con `/bj <amount>`."
          : "La mesa de blackjack ya está abierta.",
      );
      return;
    }

    const stopped = blackjackMachine.stop(groupJid);
    await this.send(
      groupJid,
      stopped
        ? "Mesa de blackjack cerrada."
        : "La mesa de blackjack no está abierta.",
    );
  }

  private async handleRouletteToggle(
    groupJid: string,
    enabled: boolean,
  ): Promise<void> {
    const group = await this.groupService.findByWhatsappId(groupJid);
    if (!group) {
      await this.send(groupJid, "This group is not registered with the bot.");
      return;
    }

    if (!this.groupService.isCasinoEnabled(group)) {
      await this.send(
        groupJid,
        "Casino is not enabled in this group. Ask an admin to run /casino enable.",
      );
      return;
    }

    const { rouletteMachine } = await import("../../core/casino/roulette");

    if (enabled) {
      const started = rouletteMachine.start(groupJid);
      await this.send(
        groupJid,
        started
          ? "🎡 Roulette machine started (30s betting · 10s lock after No more bets)."
          : "Roulette machine is already running.",
      );
      return;
    }

    const stopped = rouletteMachine.stop(groupJid);
    await this.send(
      groupJid,
      stopped
        ? "Roulette machine stopped."
        : "Roulette machine is not running.",
    );
  }
}
