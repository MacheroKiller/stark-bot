import { GroupSummaryConfigService } from "../database/services/GroupSummaryConfigService/groupSummaryConfig.service";
/** Optional integration check against an isolated local replica set. */
import { strict as assert } from "node:assert";
import { randomUUID } from "node:crypto";
import { initDatabase } from "../database/database.bootstrap";
import { getDb, getMongoClient } from "../database/mongo";
import { getGroupCollection } from "../database/models/group.model";
import { getRaceCollection } from "../database/models/race.model";
import { CasinoBankService } from "../database/services/CasinoBankService/casino-bank.service";
import { MongoRaceStore } from "../database/services/RaceService/race.store";
import { RaceIdentityService } from "../database/services/RaceService/race.identity";
import { WalletService } from "../database/services/WalletService/wallet.service";
import {
  GroupCleanupService,
  createGroupCleanupCollections,
} from "../database/services/GroupCleanupService/group-cleanup.service";
import { RaceService } from "../core/casino/race/race.service";
import { RaceScheduler } from "../core/schedulers/race.scheduler";
import { RACE_CONFIG } from "../core/casino/race/race.config";
import { racePayout, simulateRace } from "../core/casino/race/race.engine";
import logger from "../shared/utils/logger/logger";

const uri = process.env.RACE_TEST_MONGODB_URI;
if (!uri || !/^mongodb:\/\/(127\.0\.0\.1|localhost):\d+\/?(\?.*)?$/.test(uri)) {
  throw new Error(
    "Set RACE_TEST_MONGODB_URI to a local replica set URI (127.0.0.1 or localhost)",
  );
}
process.env.DB_URI = uri;
process.env.DB_NAME = `race_test_${randomUUID().replaceAll("-", "")}`;

const A = "101@g.us";
const B = "102@g.us";
const ALIAS = "101@lid";
const PLAYER = "101@s.whatsapp.net";
const OTHER = "102@s.whatsapp.net";
const wallets = new WalletService();
const store = new MongoRaceStore();
let now = new Date();
const clock = () => now;
const service = new RaceService(store, clock);
const advance = (ms: number) => {
  now = new Date(now.getTime() + ms);
};

try {
  await initDatabase(logger);
  await getGroupCollection().insertMany(
    [A, B].map((whatsappId) => ({
      whatsappId,
      name: "Test group",
      status: "approved",
      casinoEnabled: true,
    })),
  );
  await wallets.setBalance(A, ALIAS, 500);
  await wallets.setBalance(A, OTHER, 500);
  await wallets.setBalance(B, PLAYER, 500);
  const [first, second, otherGroup] = await Promise.all([
    service.start(A, "start1"),
    service.start(A, "start2"),
    service.start(B, "start1"),
  ]);
  assert.equal(first.race!._id, second.race!._id);
  assert.notEqual(first.race!._id, otherGroup.race!._id);
  assert.equal(await getRaceCollection().countDocuments({ active: true }), 2);
  const winner = simulateRace(first.race!.horses, first.race!.seed).finish[0]!
    .number;
  await Promise.all([
    service.bet(A, ALIAS, "bet1", winner, 100),
    service.bet(A, OTHER, "bet2", winner, 200),
    service.bet(B, PLAYER, "bet1", 1, 100),
  ]);
  await Promise.all([
    service.bet(A, ALIAS, "bet1", winner, 100),
    service.bet(A, ALIAS, "bet1", winner, 100),
  ]);
  assert.equal((await wallets.findWallet(A, ALIAS))!.balance, 400);
  await new RaceIdentityService(wallets, new CasinoBankService()).rekeyWallet(
    A,
    ALIAS,
    PLAYER,
  );
  assert.equal((await wallets.findWallet(A, PLAYER))!.balance, 400);
  assert.equal(
    (await store.active(A))!.bets.find((bet) => bet.userJid === PLAYER)?.amount,
    100,
  );
  assert.equal(await wallets.findWallet(A, ALIAS), null);
  await assert.rejects(() =>
    store.transaction(async (tx) => {
      assert.equal(await tx.debit(A, PLAYER, 50), true);
      await tx.bank(50);
      throw new Error("forced rollback");
    }),
  );
  assert.equal((await wallets.findWallet(A, PLAYER))!.balance, 400);
  assert.equal(
    (await new CasinoBankService().getOrCreate()).games.race?.net,
    400,
  );
  await service.cancel(A, OTHER, "cancel");
  assert.equal((await wallets.findWallet(A, OTHER))!.balance, 500);
  advance(RACE_CONFIG.bettingMs);
  assert.match(
    (await service.bet(A, OTHER, "late", 2, 100)).message!,
    /cerradas/,
  );
  await service.advance(first.race!._id);
  const persisted = await service.advance(first.race!._id);
  assert.equal(persisted?.state, "RUNNING");
  const restarted = new RaceService(new MongoRaceStore(), clock);
  const published: string[] = [];
  const delivery = {
    allowed: async () => true,
    text: async (_group: string, text: string) => {
      published.push(text);
    },
    animation: async () => {
      throw new Error("simulated renderer failure");
    },
  };
  await Promise.all([
    new RaceScheduler(service, delivery, clock).tick(),
    new RaceScheduler(restarted, delivery, clock).tick(),
  ]);
  // A second tick lets a competing scheduler recover any skipped stale transition.
  await new RaceScheduler(restarted, delivery, clock).tick();
  const completed = (await store.latest(A))!;
  const payout = racePayout(
    100,
    completed.horses.find((horse) => horse.number === winner)!,
  );
  assert.equal(completed.state, "COMPLETED");
  assert.deepEqual(completed.result, persisted?.result);
  assert.equal(completed.bets[0]!.payout, payout);
  assert.equal((await wallets.findWallet(A, PLAYER))!.balance, 400 + payout);
  const completedB = (await store.latest(B))!;
  assert.equal(completedB.state, "COMPLETED");
  assert.equal(
    (await new CasinoBankService().getOrCreate()).games.race?.net,
    200 - payout - completedB.bets[0]!.payout!,
  );
  assert.equal((await store.history(A, PLAYER)).length, 1);
  assert.equal(
    published.filter((text) => text.includes("Tenemos un ganador")).length,
    2,
  );
  // Old messages cannot create another race or stake after cooldown.
  advance(RACE_CONFIG.cooldownMs);
  assert.match((await service.start(A, "start1")).message!, /procesado/);
  const another = await service.start(A, "new");
  assert.equal(another.created, true);
  assert.match(
    (await service.bet(A, PLAYER, "bet1", 1, 100)).message!,
    /procesado/,
  );
  await service.bet(A, PLAYER, "new-bet", 1, 100);
  await new GroupCleanupService(
    new GroupSummaryConfigService(),
    createGroupCleanupCollections(service),
  ).purgeGroup(A);
  assert.equal(
    await getRaceCollection().countDocuments({ groupWhatsappId: A }),
    0,
  );
  assert.equal(await wallets.findWallet(A, PLAYER), null);
  assert.equal((await store.history(B)).length, 1);
  console.log(
    "MongoDB integration passed (concurrency, rollback, identity, settlement, recovery, fallback, purge).",
  );
} finally {
  await getDb().dropDatabase();
  await getMongoClient().close();
}
