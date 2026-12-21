import { describe, expect, test } from "bun:test";
import { RaceCommand } from "../../../commands/casino/race.command";
import { RaceScheduler } from "../../schedulers/race.scheduler";
import type { RaceDelivery } from "../../schedulers/race.scheduler";
import { RACE_CONFIG } from "./race.config";
import { racePayout } from "./race.engine";
import { RaceService } from "./race.service";
import type { RaceStore, RaceTransaction } from "./race.store";
import type { Race } from "./race.types";

const A = "1001@g.us";
const B = "1002@g.us";
const PLAYER = "10001@s.whatsapp.net";
const OTHER = "10002@s.whatsapp.net";

interface Data {
  races: Map<string, Race>;
  wallets: Map<string, number>;
  receipts: Set<string>;
  bank: number;
}

/** Transactional test double: snapshots roll back together on any failure.
 * Serializing callbacks models committed Mongo transactions and their retries. */
class MemoryStore implements RaceStore {
  data: Data = {
    races: new Map(),
    wallets: new Map(),
    receipts: new Set(),
    bank: 0,
  };
  eligible = new Set([A, B]);
  failBank = false;
  private pending = Promise.resolve();
  private key(group: string, user: string) {
    return `${group}:${user}`;
  }
  balance(group: string, user: string) {
    return this.data.wallets.get(this.key(group, user)) ?? 0;
  }
  seed(group: string, user: string, amount: number) {
    this.data.wallets.set(this.key(group, user), amount);
  }
  transaction<T>(work: (tx: RaceTransaction) => Promise<T>): Promise<T> {
    const operation = this.pending.then(async () => {
      const draft = structuredClone(this.data);
      const lookup = (group: string, active: boolean) =>
        [...draft.races.values()]
          .reverse()
          .find(
            (race) => race.groupWhatsappId === group && race.active === active,
          ) ?? null;
      const tx: RaceTransaction = {
        eligible: async (group) => this.eligible.has(group),
        active: async (group) => lookup(group, true),
        latest: async (group) => lookup(group, false),
        get: async (id) => draft.races.get(id) ?? null,
        insert: async (race) => {
          if (lookup(race.groupWhatsappId, true))
            throw new Error("duplicate active race");
          draft.races.set(race._id, race);
        },
        save: async (race) => {
          draft.races.set(race._id, race);
        },
        remember: async (group, message) => {
          const key = `${group}:${message}`;
          if (draft.receipts.has(key)) return false;
          draft.receipts.add(key);
          return true;
        },
        debit: async (group, user, amount) => {
          const key = this.key(group, user);
          const balance = draft.wallets.get(key) ?? 0;
          if (balance < amount) return false;
          draft.wallets.set(key, balance - amount);
          return true;
        },
        credit: async (group, user, amount) => {
          const key = this.key(group, user);
          draft.wallets.set(key, (draft.wallets.get(key) ?? 0) + amount);
        },
        bank: async (amount) => {
          if (this.failBank) throw new Error("bank unavailable");
          draft.bank += amount;
        },
      };
      const result = await work(tx);
      this.data = structuredClone(draft);
      return structuredClone(result);
    });
    this.pending = operation.then(
      () => {},
      () => {},
    );
    return operation;
  }
  async active(group: string) {
    return structuredClone(
      [...this.data.races.values()].find(
        (race) => race.groupWhatsappId === group && race.active,
      ) ?? null,
    );
  }
  async latest(group: string) {
    return structuredClone(
      [...this.data.races.values()]
        .reverse()
        .find((race) => race.groupWhatsappId === group && !race.active) ?? null,
    );
  }
  async history(group: string, user?: string) {
    return structuredClone(
      [...this.data.races.values()]
        .filter(
          (race) =>
            race.groupWhatsappId === group &&
            race.state === "COMPLETED" &&
            (!user || race.bets.some((bet) => bet.userJid === user)),
        )
        .reverse(),
    );
  }
  async due(now: Date) {
    return structuredClone(
      [...this.data.races.values()].filter(
        (race) =>
          race.active ||
          (race.notification &&
            !race.notification.sent &&
            race.notification.nextAt <= now &&
            race.notification.attempts < RACE_CONFIG.notificationMaxAttempts),
      ),
    );
  }
  async claimNotification(id: string, now: Date, token: string) {
    const race = this.data.races.get(id);
    const note = race?.notification;
    if (
      !race ||
      !note ||
      note.sent ||
      note.nextAt > now ||
      note.attempts >= RACE_CONFIG.notificationMaxAttempts
    )
      return null;
    note.token = token;
    note.attempts++;
    note.nextAt = new Date(now.getTime() + RACE_CONFIG.notificationLeaseMs);
    return structuredClone(race);
  }
  async finishNotification(
    id: string,
    token: string,
    sent: boolean,
    now: Date,
  ) {
    const note = this.data.races.get(id)?.notification;
    if (!note || note.token !== token) return;
    note.sent = sent;
    note.nextAt = new Date(now.getTime() + RACE_CONFIG.notificationRetryMs);
    delete note.token;
  }
}

function setup() {
  const store = new MemoryStore();
  let now = new Date("2026-01-01T00:00:00Z");
  const clock = () => new Date(now);
  const advanceTime = (ms: number) => {
    now = new Date(now.getTime() + ms);
  };
  const service = new RaceService(store, clock);
  store.seed(A, PLAYER, 500);
  store.seed(A, OTHER, 500);
  store.seed(B, PLAYER, 500);
  return { store, clock, advanceTime, service };
}

function delivery() {
  const texts: string[] = [];
  const videos: Race[] = [];
  const adapter: RaceDelivery = {
    allowed: async () => true,
    text: async (_group, text) => {
      texts.push(text);
    },
    animation: async (race) => {
      videos.push(race);
    },
  };
  return { adapter, texts, videos };
}

describe("multiplayer race lifecycle", () => {
  test("concurrent starts make exactly one active race per group; groups run independently", async () => {
    const { service, store } = setup();
    const [a, duplicate, b] = await Promise.all([
      service.start(A, "start-a"),
      service.start(A, "start-a2"),
      service.start(B, "start-b"),
    ]);
    expect(a.race?._id).toBe(duplicate.race?._id);
    expect(a.race?._id).not.toBe(b.race?._id);
    expect([a.created, duplicate.created].filter(Boolean)).toHaveLength(1);
    expect(store.data.races.size).toBe(2);
    expect((await service.start(A, "start-a")).message).toContain("procesado");
  });

  test("multiple participants, replacement, integer validation, funds, scope and refund", async () => {
    const { service, store } = setup();
    await service.start(A, "start");
    await Promise.all([
      service.bet(A, PLAYER, "one", 1, 200),
      service.bet(A, OTHER, "two", 2, 300),
    ]);
    expect((await store.active(A))?.bets).toHaveLength(2);
    expect(store.balance(A, PLAYER)).toBe(300);
    expect(store.balance(A, OTHER)).toBe(200);
    expect(store.data.bank).toBe(500);
    expect((await service.bet(A, PLAYER, "one", 1, 200)).message).toContain(
      "procesado",
    );
    expect((await service.bet(A, PLAYER, "three", 3, 501)).message).toContain(
      "saldo",
    );
    expect((await service.bet(A, PLAYER, "four", 99, 50)).message).toContain(
      "caballo",
    );
    for (const amount of [0, -1, 1.5, NaN, Infinity, RACE_CONFIG.maxBet + 1])
      expect(
        (await service.bet(A, PLAYER, "invalid", 1, amount)).message,
      ).toContain("enteras");
    expect((await service.bet(B, PLAYER, "one", 1, 50)).message).toContain(
      "No hay",
    );
    await service.bet(A, PLAYER, "replace", 3, 100);
    expect(store.balance(A, PLAYER)).toBe(400);
    expect(
      (await store.active(A))?.bets.find((bet) => bet.userJid === PLAYER)
        ?.horse,
    ).toBe(3);
    const cancelled = await service.cancel(A, PLAYER, "cancel");
    expect(cancelled.message).toContain("100");
    expect(store.balance(A, PLAYER)).toBe(500);
    expect(store.balance(B, PLAYER)).toBe(500);
    expect(store.data.bank).toBe(300);
    await service.cancel(A, PLAYER, "cancel");
    expect(store.balance(A, PLAYER)).toBe(500);
  });

  test("failed bank update rolls back wallet, stake and duplicate receipt", async () => {
    const { service, store } = setup();
    await service.start(A, "start");
    store.failBank = true;
    await expect(service.bet(A, PLAYER, "bet", 1, 100)).rejects.toThrow(
      "bank unavailable",
    );
    expect(store.balance(A, PLAYER)).toBe(500);
    expect((await store.active(A))?.bets).toEqual([]);
    store.failBank = false;
    expect((await service.bet(A, PLAYER, "bet", 1, 100)).bet?.amount).toBe(100);
    expect(store.balance(A, PLAYER)).toBe(400);
  });

  test("deadline is enforced without a scheduler tick, abandoned races refund", async () => {
    const { service, store, advanceTime } = setup();
    const race = (await service.start(A, "start")).race!;
    await service.bet(A, PLAYER, "bet", 1, 100);
    advanceTime(RACE_CONFIG.bettingMs);
    expect((await service.bet(A, OTHER, "late", 2, 100)).message).toContain(
      "cerradas",
    );
    expect((await service.cancel(A, PLAYER, "late-cancel")).message).toContain(
      "cerradas",
    );
    advanceTime(RACE_CONFIG.abandonMs);
    expect((await service.advance(race._id))?.state).toBe("CANCELLED");
    expect(store.balance(A, PLAYER)).toBe(500);
    expect(store.data.bank).toBe(0);
  });

  test("scheduler automatically settles concurrent groups using the persisted simulation", async () => {
    const { service, store, clock, advanceTime } = setup();
    const a = (await service.start(A, "a")).race!;
    const b = (await service.start(B, "b")).race!;
    await service.bet(A, PLAYER, "bet", 1, 100);
    await service.bet(A, OTHER, "bet2", 2, 100);
    await service.bet(B, PLAYER, "bet", 3, 100);
    advanceTime(RACE_CONFIG.bettingMs);
    const { adapter, videos } = delivery();
    await new RaceScheduler(service, adapter, clock).tick();
    expect(videos.map((race) => race._id).sort()).toEqual(
      [a._id, b._id].sort(),
    );
    let net = 300;
    for (const race of videos) {
      expect(race.state).toBe("COMPLETED");
      expect(race.result).toEqual(store.data.races.get(race._id)?.result);
      const winner = race.horses.find(
        (horse) => horse.number === race.result!.finish[0]!.number,
      )!;
      for (const bet of race.bets) {
        const expected =
          bet.horse === winner.number ? racePayout(bet.amount, winner) : 0;
        expect(bet.payout).toBe(expected);
        expect(store.balance(race.groupWhatsappId, bet.userJid)).toBe(
          400 + expected,
        );
        net -= expected;
      }
    }
    expect(store.data.bank).toBe(net);
    expect(await store.active(A)).toBeNull();
    expect(await store.active(B)).toBeNull();
    expect((await service.start(A, "cooldown")).message).toContain("próxima");
    advanceTime(RACE_CONFIG.cooldownMs);
    expect((await service.start(A, "new")).created).toBe(true);
    const stale = await service.bet(
      A,
      PLAYER,
      "previous-race-message",
      1,
      100,
      new Date(a.createdAt.getTime() + 2000),
    );
    expect(stale.message).toContain("anterior");
  });

  test("restart after persisted result and failed settlement; concurrent workers never pay twice", async () => {
    const { service, store, clock, advanceTime } = setup();
    const race = (await service.start(A, "start")).race!;
    // Ensure a winning bet for the rollback test, based on known simulation in this fixture only.
    const { simulateRace } = await import("./race.engine");
    const winner = simulateRace(race.horses, race.seed).finish[0]!.number;
    await service.bet(A, PLAYER, "bet", winner, 100);
    advanceTime(RACE_CONFIG.bettingMs);
    expect((await service.advance(race._id))?.state).toBe("LOCKED");
    const running = await service.advance(race._id);
    expect(running?.state).toBe("RUNNING");
    expect(running?.result).toBeDefined();
    const restarted = new RaceService(store, clock);
    expect((await restarted.advance(race._id))?.state).toBe("SETTLING");
    store.failBank = true;
    await expect(restarted.advance(race._id)).rejects.toThrow();
    expect(store.balance(A, PLAYER)).toBe(400);
    store.failBank = false;
    await Promise.all([restarted.advance(race._id), service.advance(race._id)]);
    const done = await store.latest(A);
    expect(done?.result).toEqual(running?.result);
    expect(done?.state).toBe("COMPLETED");
    expect(store.balance(A, PLAYER)).toBe(400 + done!.bets[0]!.payout!);
    expect(store.data.bank).toBe(100 - done!.bets[0]!.payout!);
  });

  test("multimedia failure uses text; failed delivery retries without changing money", async () => {
    const { service, store, clock, advanceTime } = setup();
    const race = (await service.start(A, "start")).race!;
    await service.bet(A, PLAYER, "bet", 1, 100);
    advanceTime(RACE_CONFIG.bettingMs);
    let failText = true;
    const texts: string[] = [];
    const adapter: RaceDelivery = {
      allowed: async () => true,
      animation: async () => {
        throw new Error("renderer failed");
      },
      text: async (_g, text) => {
        if (failText) throw new Error("offline");
        texts.push(text);
      },
    };
    await new RaceScheduler(service, adapter, clock).tick();
    const wallet = store.balance(A, PLAYER);
    expect(store.data.races.get(race._id)?.state).toBe("COMPLETED");
    expect(store.data.races.get(race._id)?.notification?.sent).toBe(false);
    failText = false;
    advanceTime(RACE_CONFIG.notificationRetryMs);
    await new RaceScheduler(
      new RaceService(store, clock),
      adapter,
      clock,
    ).tick();
    expect(texts.join("\n")).toContain("Tenemos un ganador");
    expect(store.data.races.get(race._id)?.notification?.sent).toBe(true);
    expect(store.balance(A, PLAYER)).toBe(wallet);
  });

  test("casino disable cancels before the simulation or settles an existing result", async () => {
    const { service, store, advanceTime } = setup();
    await service.start(A, "start");
    await service.bet(A, PLAYER, "bet", 1, 100);
    store.eligible.delete(A);
    await service.closeGroup(A);
    expect((await store.latest(A))?.state).toBe("CANCELLED");
    expect(store.balance(A, PLAYER)).toBe(500);
    store.eligible.add(A);
    advanceTime(RACE_CONFIG.cooldownMs);
    const race = (await service.start(A, "start2")).race!;
    advanceTime(RACE_CONFIG.bettingMs);
    await service.advance(race._id);
    await service.advance(race._id);
    store.eligible.delete(A);
    await service.closeGroup(A);
    expect((await store.latest(A))?.state).toBe("COMPLETED");
  });

  test("WhatsApp command routes help, bets, status and group guard using injected service", async () => {
    const { service, store } = setup();
    const responses: string[] = [];
    const handler = new RaceCommand(service, async (_group, text) => {
      responses.push(text);
    });
    const execute = (text: string, id: string) =>
      handler.execute(text, A, PLAYER, { key: { id, remoteJid: A } });
    await execute("/race", "start");
    await execute("/race bet 2 100", "bet");
    await execute("/race mybet", "mine");
    await execute("/race horses", "horses");
    await execute("/race cancel", "cancel");
    await execute("/race help", "help");
    await handler.execute("/race", PLAYER, PLAYER, {
      key: { id: "dm", remoteJid: PLAYER },
    });
    expect(responses.join("\n")).toContain("Apuesta registrada");
    expect(responses.join("\n")).toContain("Tu apuesta");
    expect(responses.join("\n")).toContain("Vel.");
    expect(responses.join("\n")).toContain("Apuesta cancelada");
    expect(responses.join("\n")).toContain("solo funciona en un grupo");
    expect(store.balance(A, PLAYER)).toBe(500);
  });
});
