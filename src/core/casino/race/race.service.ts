import { randomBytes, randomUUID } from "node:crypto";
import { Service, Token } from "../../../framework/container";
import { RACE_CONFIG } from "./race.config";
import { createHorses, racePayout, simulateRace } from "./race.engine";
import { RACE_STORE, type RaceStore, type RaceTransaction } from "./race.store";
import type { Horse, Race, RaceBet, RaceState } from "./race.types";

export type RaceActionResult = {
  race?: Race;
  bet?: RaceBet;
  message?: string;
  created?: boolean;
};

const transitions: Record<RaceState, readonly RaceState[]> = {
  CREATED: ["BETTING", "CANCELLED"],
  BETTING: ["LOCKED", "CANCELLED"],
  LOCKED: ["RUNNING", "CANCELLED"],
  RUNNING: ["SETTLING"],
  SETTLING: ["COMPLETED"],
  COMPLETED: [],
  CANCELLED: [],
};

function transition(race: Race, state: RaceState): void {
  if (!transitions[race.state].includes(state))
    throw new Error(`Invalid race transition ${race.state} -> ${state}`);
  race.state = state;
}

function expiry(now: Date): Date {
  return new Date(now.getTime() + RACE_CONFIG.historyDays * 86_400_000);
}

function complete(
  race: Race,
  state: "COMPLETED" | "CANCELLED",
  now: Date,
): void {
  transition(race, state);
  race.active = false;
  race.completedAt = now;
  race.expiresAt = expiry(now);
  race.notification = {
    kind: state === "COMPLETED" ? "result" : "cancelled",
    nextAt: now,
    attempts: 0,
    sent: false,
  };
}

export const RACE_CLOCK = new Token<() => Date>("Race clock");
export const RACE_HORSE_GENERATOR = new Token<
  (seed: number) => Promise<Horse[]>
>("Race horse generator");

@Service(RACE_STORE, RACE_CLOCK, RACE_HORSE_GENERATOR)
export class RaceService {
  constructor(
    readonly store: RaceStore,
    private readonly clock: () => Date = () => new Date(),
    private readonly generateHorses: (
      seed: number,
    ) => Promise<Horse[]> = async (seed) => createHorses(seed),
  ) {}

  async start(group: string, messageId: string): Promise<RaceActionResult> {
    if (!RACE_CONFIG.enabled)
      return { message: "Las carreras están deshabilitadas." };
    // Generates public odds independently of the private simulation seed.
    const catalogSeed = randomBytes(4).readUInt32LE();
    const seed = randomBytes(4).readUInt32LE();
    // A status request normally needs no odds generation. Concurrent creation
    // is still decided by the transaction and unique active-group index.
    const activeBefore = await this.store.active(group);
    const horses = activeBefore
      ? undefined
      : await this.generateHorses(catalogSeed);
    return this.store.transaction(async (tx) => {
      const now = this.clock();
      if (!(await tx.remember(group, messageId, expiry(now))))
        return { message: "Ese mensaje ya fue procesado." };
      const active = await tx.active(group);
      if (active) return { race: active };
      if (!(await tx.eligible(group)))
        return { message: "Las carreras no están disponibles en este grupo." };
      const latest = await tx.latest(group);
      const nextAt =
        (latest?.completedAt?.getTime() ?? 0) + RACE_CONFIG.cooldownMs;
      if (latest && now.getTime() < nextAt)
        return {
          message: `⏳ La próxima carrera estará disponible en ${Math.ceil((nextAt - now.getTime()) / 1000)} s.`,
        };
      const lineup = horses ?? (await this.generateHorses(catalogSeed));
      const openedAt = this.clock();
      const race: Race = {
        _id: randomUUID(),
        groupWhatsappId: group,
        state: "CREATED",
        active: true,
        createdAt: openedAt,
        closesAt: new Date(openedAt.getTime() + RACE_CONFIG.bettingMs),
        seed,
        simulation: {
          distance: RACE_CONFIG.distance,
          stepSeconds: RACE_CONFIG.stepSeconds,
          maxSimulationSeconds: RACE_CONFIG.maxSimulationSeconds,
        },
        horses: lineup,
        bets: [],
      };
      await tx.insert(race);
      transition(race, "BETTING");
      await tx.save(race);
      return { race, created: true };
    });
  }

  /** Replacement uses only the stake difference. Wallet, bank, race and receipt commit together. */
  async bet(
    group: string,
    user: string,
    messageId: string,
    horse: number,
    amount: number,
    sentAt?: Date,
  ): Promise<RaceActionResult> {
    if (
      !Number.isSafeInteger(amount) ||
      amount < RACE_CONFIG.minBet ||
      amount > RACE_CONFIG.maxBet
    ) {
      return {
        message: `⚠️ Apostá entre ${RACE_CONFIG.minBet} y ${RACE_CONFIG.maxBet} monedas enteras.`,
      };
    }
    return this.changeBet(
      group,
      user,
      messageId,
      { userJid: user, horse, amount },
      sentAt,
    );
  }

  cancel(
    group: string,
    user: string,
    messageId: string,
    sentAt?: Date,
  ): Promise<RaceActionResult> {
    return this.changeBet(group, user, messageId, undefined, sentAt);
  }

  private async changeBet(
    group: string,
    user: string,
    messageId: string,
    replacement?: RaceBet,
    sentAt?: Date,
  ): Promise<RaceActionResult> {
    // Bind an incoming message to the race it saw. A transaction retry must
    // never carry a delayed stake into a later race in the same group.
    const observed = await this.store.active(group);
    return this.store.transaction(async (tx) => {
      const now = this.clock();
      if (!(await tx.remember(group, messageId, expiry(now))))
        return { message: "Ese mensaje ya fue procesado." };
      const race = await tx.active(group);
      if (!race || !observed)
        return {
          message:
            "No hay una carrera activa. Escribí `/race` para iniciar una.",
        };
      if (
        race._id !== observed._id ||
        (sentAt && sentAt.getTime() + 999 < race.createdAt.getTime())
      )
        return {
          message: "⚠️ Ese mensaje corresponde a una carrera anterior.",
        };
      if (
        race.state !== "BETTING" ||
        this.clock() >= race.closesAt ||
        !RACE_CONFIG.enabled ||
        !(await tx.eligible(group))
      )
        return { message: "🔒 Las apuestas están cerradas." };
      const previous = race.bets.find((bet) => bet.userJid === user);
      if (
        replacement &&
        !race.horses.some((horse) => horse.number === replacement.horse)
      )
        return {
          message: "⚠️ Ese caballo no existe. Consultá `/race horses`.",
        };
      if (!replacement && !previous)
        return { message: "No tenés una apuesta para cancelar." };
      if (
        replacement &&
        !previous &&
        race.bets.length >= RACE_CONFIG.maxBettors
      )
        return { message: "La carrera alcanzó el límite de participantes." };
      const delta = (replacement?.amount ?? 0) - (previous?.amount ?? 0);
      if (delta > 0 && !(await tx.debit(group, user, delta)))
        return { message: "⚠️ No tenés saldo suficiente." };
      if (delta < 0) await tx.credit(group, user, -delta);
      await tx.bank(delta);
      race.bets = race.bets.filter((bet) => bet.userJid !== user);
      if (replacement) race.bets.push(replacement);
      await tx.save(race);
      return {
        race,
        bet: replacement,
        message: replacement
          ? undefined
          : `↩️ Apuesta cancelada. Recuperaste ${previous!.amount} monedas.`,
      };
    });
  }

  /** Each transition commits before the next one. Safe to resume after any restart. */
  async advance(
    id: string,
    expected?: RaceState,
    forceClose = false,
  ): Promise<Race | null> {
    return this.store.transaction(async (tx) => {
      const race = await tx.get(id);
      if (!race?.active) return race;
      if (expected && race.state !== expected) return null;
      const now = this.clock();
      const group = race.groupWhatsappId;
      if (
        ["CREATED", "BETTING", "LOCKED"].includes(race.state) &&
        (forceClose ||
          !RACE_CONFIG.enabled ||
          !(await tx.eligible(group, false)) ||
          now.getTime() - race.closesAt.getTime() >= RACE_CONFIG.abandonMs)
      ) {
        await this.refund(tx, race, now);
        return race;
      }
      switch (race.state) {
        case "CREATED":
          transition(race, "BETTING");
          break;
        case "BETTING":
          if (now < race.closesAt) return race;
          transition(race, "LOCKED");
          break;
        case "LOCKED":
          race.result = simulateRace(
            race.horses,
            race.seed,
            true,
            race.simulation,
          );
          transition(race, "RUNNING");
          break;
        case "RUNNING":
          transition(race, "SETTLING");
          break;
        case "SETTLING": {
          const winner = race.horses.find(
            (horse) => horse.number === race.result!.finish[0]!.number,
          )!;
          let total = 0;
          for (const bet of race.bets) {
            bet.payout =
              bet.horse === winner.number ? racePayout(bet.amount, winner) : 0;
            if (bet.payout > 0) await tx.credit(group, bet.userJid, bet.payout);
            total += bet.payout;
          }
          await tx.bank(-total);
          complete(race, "COMPLETED", now);
          break;
        }
        default:
          return race;
      }
      await tx.save(race);
      return race;
    });
  }

  private async refund(tx: RaceTransaction, race: Race, now: Date) {
    let total = 0;
    for (const bet of race.bets) {
      await tx.credit(race.groupWhatsappId, bet.userJid, bet.amount);
      bet.payout = bet.amount;
      total += bet.amount;
    }
    await tx.bank(-total);
    complete(race, "CANCELLED", now);
    await tx.save(race);
  }

  /** Called when the casino is disabled, before its economy can be reset. */
  async closeGroup(group: string): Promise<void> {
    const race = await this.store.active(group);
    if (!race) return;
    let current: Race | null = race;
    while (current?.active)
      current = await this.advance(current._id, undefined, true);
  }
}
