import { applicationContainer } from "../application.container";
import { bindWhatsApp } from "../core/whatsapp/whatsapp.bindings";
import { resolveCommands } from "../framework/command";
import { CasinoCommand } from "./casino/casino.command";
import { BjCommand } from "./casino/bj.command";
import { BlackjackCommand } from "./casino/blackjack.command";
import { CfCommand } from "./casino/cf.command";
import { CoinflipCommand } from "./casino/coinflip.command";
import { RaceCommand } from "./casino/race.command";
import { RCommand } from "./casino/r.command";
import { RouletteCommand } from "./casino/roulette.command";
import { SbCommand } from "./casino/sb.command";
import { SicCommand } from "./casino/sic.command";
import {
  DisableBotCommand,
  EnableBotCommand,
} from "./config/botToggle.command";
import { GroupsCommand } from "./config/groups.command";
import { IdCommand } from "./moderation/id.command";
import { GlobalDisableCommand } from "./config/globalDisable.command";
import { GlobalEnableCommand } from "./config/globalEnable.command";
import { GroupConfigCommand } from "./config/groupConfig.command";
import { SetMessagesCommand } from "./config/setMessages.command";
import { SetSummaryPromptCommand } from "./config/setSummaryPrompt.command";
import { BalanceCommand } from "./economy/balance.command";
import { PayCommand } from "./economy/pay.command";
import { PaydayCommand } from "./economy/payday.command";
import { ShopCommand } from "./economy/shop.command";
import { ApproveCommand } from "./moderation/approve.command";
import { BanCommand } from "./moderation/ban.command";
import { MimicCommand } from "./moderation/mimic.command";
import { MuteCommand } from "./moderation/mute.command";
import { PurgeCommand } from "./moderation/purge.command";
import { RejectCommand } from "./moderation/reject.command";
import { ResetCommand } from "./moderation/reset.command";
import { UnmimicCommand } from "./moderation/unmimic.command";
import { UnmuteCommand } from "./moderation/unmute.command";
import { AnvilCommand } from "./games/anvil.command";
import { BottleCommand } from "./games/bottle.command";
import { FishCommand } from "./games/fish.command";
import { GiveCommand } from "./games/give.command";
import { InventoryCommand } from "./games/inventory.command";
import { TradeCommand } from "./games/trade.command";
import { QAliasCommand, QuoteCommand } from "./media/quote.command";
import { StickerCommand } from "./media/sticker.command";
import { AttackCommand } from "./player/attack.command";
import { DrinkCommand } from "./player/drink.command";
import { DrugCommand } from "./player/drug.command";
import { HpCommand } from "./player/hp.command";
import { PlayerCommand } from "./player/player.command";
import { FindCommand } from "./utility/find.command";
import { FindTopCommand } from "./utility/findTop.command";
import { HelpCommand } from "./utility/help.command";
import { IaCommand } from "./utility/ia.command";
import { InvokeCommand } from "./utility/invoke.command";
import { JobCommand } from "./utility/job.command";
import { PingCommand } from "./utility/ping.command";
import { TopCommand } from "./utility/top.command";

bindWhatsApp(applicationContainer);

export const handlers = resolveCommands(applicationContainer, [
  new PingCommand(),
  new TopCommand(),
  new FindCommand(),
  new BanCommand(),
  new MuteCommand(),
  new UnmuteCommand(),
  new MimicCommand(),
  new UnmimicCommand(),
  new FindTopCommand(),
  new ResetCommand(),
  new HelpCommand(),
  new JobCommand(),
  new PurgeCommand(),
  new ApproveCommand(),
  new RejectCommand(),
  new GlobalDisableCommand(),
  new GlobalEnableCommand(),
  new GroupConfigCommand(),
  new SetMessagesCommand(),
  new SetSummaryPromptCommand(),
  CasinoCommand,
  new SicCommand(),
  new SbCommand(),
  new RouletteCommand(),
  new RCommand(),
  new CoinflipCommand(),
  new CfCommand(),
  new BlackjackCommand(),
  new BjCommand(),
  RaceCommand,
  new PayCommand(),
  new PaydayCommand(),
  new BalanceCommand(),
  new ShopCommand(),
  new HpCommand(),
  new AttackCommand(),
  new DrinkCommand(),
  new DrugCommand(),
  new PlayerCommand(),
  new IaCommand(),
  new InvokeCommand(),
  new StickerCommand(),
  new QuoteCommand(),
  new QAliasCommand(),
  new FishCommand(),
  new AnvilCommand(),
  new InventoryCommand(),
  new TradeCommand(),
  GiveCommand,
  new BottleCommand(),
  new EnableBotCommand(),
  new DisableBotCommand(),
  new GroupsCommand(),
  new IdCommand(),
]);
