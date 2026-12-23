import type { proto } from "baileys";
import { formatCopCurrency } from "../../shared/utils/currency/format-cop";
import { buildCasinoGamesMenu } from "../../core/casino/casino.menu";
import { blackjackMachine } from "../../core/casino/blackjack";
import { casinoWinStreak } from "../../core/casino/casino-revenge";
import { coinflipCooldown } from "../../core/casino/coinflip";
import { rouletteMachine } from "../../core/casino/roulette";
import { sicBoMachine } from "../../core/casino/sic-bo";
import { attackCooldown } from "../../core/player/attack.cooldown";
import { drugBuffs } from "../../core/player/drug-buffs";
import { RaceService } from "../../core/casino/race/race.service";
import {
  TEXT_SENDER,
  WHATSAPP_SOCKET,
  type TextSender,
  type SocketProvider,
} from "../../core/whatsapp/whatsapp.tokens";
import { CasinoBankService } from "../../database/services/CasinoBankService/casino-bank.service";
import { GroupService } from "../../database/services/GroupService/group.service";
import { UserService } from "../../database/services/UserService/user.service";
import { WalletService } from "../../database/services/WalletService/wallet.service";
import { participantJid } from "../../shared/utils/jid/identity-map";
import logger from "../../shared/utils/logger/logger";
import { Commands } from "../commands.enum";
import { BaseCommand, Command } from "../../framework/command";
import { requireGroup } from "../shared/require-group";

/** House capital injected on every `/casino enable` (full bank reset). */
const CASINO_ENABLE_BANK = 100_000_000;
/** Starting cash for every current group participant on enable. */
const CASINO_ENABLE_PLAYER_CASH = 1_000;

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
  UserService,
  CasinoBankService,
  WalletService,
  TEXT_SENDER,
  WHATSAPP_SOCKET,
)
export class CasinoCommand extends BaseCommand {
  constructor(
    private readonly raceService: Pick<RaceService, "closeGroup">,
    private readonly groupService: GroupService,
    private readonly userService: UserService,
    private readonly casinoBankService: CasinoBankService,
    private readonly walletService: WalletService,
    private readonly send: TextSender,
    private readonly getSocket: SocketProvider,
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
      await this.seedCasinoEconomy(groupJid);
      await this.groupService.setCasinoEnabled(groupJid, true);
      await this.send(groupJid, "🎰 Casino activado.");
      return;
    }

    await this.groupService.setCasinoEnabled(groupJid, false);
    sicBoMachine.stop(groupJid);
    rouletteMachine.stop(groupJid);
    blackjackMachine.stop(groupJid);
    await this.raceService.closeGroup(groupJid);
    await this.send(groupJid, "Casino disabled in this group.");
  }

  /**
   * Reset bank, wallets, inventory, weapons, luxuries, HP and timed effects.
   * Intentionally silent aside from the single enable reply.
   */
  private async seedCasinoEconomy(groupJid: string): Promise<void> {
    await this.raceService.closeGroup(groupJid);
    await this.casinoBankService.resetWithCapital(CASINO_ENABLE_BANK);
    await this.userService.resetGroupPlayers(groupJid);
    await this.walletService.resetGroupWallets(
      groupJid,
      CASINO_ENABLE_PLAYER_CASH,
    );
    drugBuffs.clearGroup(groupJid);
    casinoWinStreak.clearGroup(groupJid);
    attackCooldown.clearGroup(groupJid);
    coinflipCooldown.clearGroup(groupJid);

    try {
      const meta = await this.getSocket().groupMetadata(groupJid);
      const participantIds = (meta.participants ?? [])
        .filter((p) => Boolean(p.id))
        .map(participantJid);

      await this.walletService.setBalancesForUsers(
        groupJid,
        participantIds,
        CASINO_ENABLE_PLAYER_CASH,
      );
    } catch (error) {
      logger.error("Casino enable wallet seed failed", { groupJid, error });
    }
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
