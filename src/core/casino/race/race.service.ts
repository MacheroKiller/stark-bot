import { randomBytes, randomUUID } from "node:crypto";
import { Service, Token } from "../../../framework/container";
import { RACE_CONFIG } from "./race.config";
import { createHorses, racePayout, simulateRace } from "./race.engine";
import { RACE_STORE, type RaceStore } from "./race.store";
import type {
  Horse,
  Race,
  RaceBet,
  RaceOperation,
  RaceState,
  RaceWalletChange,
} from "./race.types";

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
    if (!(await this.store.remember(group, messageId, expiry(this.clock()))))
      return { message: "Ese mensaje ya fue procesado." };
    let horses: Horse[] | undefined;
    for (;;) {
      const active = await this.store.active(group);
      if (active) return { race: active };
      if (!(await this.store.eligible(group)))
        return { message: "Las carreras no están disponibles en este grupo." };
      const latest = await this.store.latest(group);
      const nextAt =
        (latest?.completedAt?.getTime() ?? 0) + RACE_CONFIG.cooldownMs;
      const now = this.clock();
      if (latest && now.getTime() < nextAt)
        return {
          message: `⏳ La próxima carrera estará disponible en ${Math.ceil((nextAt - now.getTime()) / 1000)} s.`,
        };
      if (!horses) {
        horses = await this.generateHorses(randomBytes(4).readUInt32LE());
        // Odds generation may have taken time. Recheck eligibility, active race and cooldown.
        continue;
      }
      const race: Race = {
        _id: randomUUID(),
        groupWhatsappId: group,
        state: "CREATED",
        active: true,
        revision: 0,
        createdAt: now,
        closesAt: new Date(now.getTime() + RACE_CONFIG.bettingMs),
        seed: randomBytes(4).readUInt32LE(),
        simulation: {
          distance: RACE_CONFIG.distance,
          stepSeconds: RACE_CONFIG.stepSeconds,
          maxSimulationSeconds: RACE_CONFIG.maxSimulationSeconds,
        },
        horses,
        bets: [],
      };
      transition(race, "BETTING");
      // The partial unique index elects one starter, including across bot processes.
      if (!(await this.store.insert(race))) continue;
      if (!(await this.store.eligible(group))) {
        await this.closeGroup(group);
        return { message: "Las carreras no están disponibles en este grupo." };
      }
      return { race, created: true };
    }
  }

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
    )
      return {
        message: `⚠️ Apostá entre ${RACE_CONFIG.minBet} y ${RACE_CONFIG.maxBet} monedas enteras.`,
      };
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
    const observed = await this.store.active(group);
    if (!(await this.store.remember(group, messageId, expiry(this.clock()))))
      return { message: "Ese mensaje ya fue procesado." };
    for (;;) {
      const race = await this.store.active(group);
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
      if (race.pending) {
        await this.resume(race);
        continue;
      }
      if (
        race.state !== "BETTING" ||
        this.clock() >= race.closesAt ||
        !RACE_CONFIG.enabled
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
      const walletChanges =
        delta === 0
          ? []
          : [
              {
                walletId: await this.requireWallet(group, user),
                amount: -delta,
              },
            ];
      const key = await this.store.nextEffect(race, true);
      if (!key || this.clock() >= race.closesAt)
        return { message: "🔒 Las apuestas están cerradas." };
      const bets = race.bets.filter((bet) => bet.userJid !== user);
      if (replacement) bets.push(replacement);
      const reserved = await this.store.save(race, {
        ...race,
        pending: { key, bets, walletChanges, bankChange: delta },
      });
      if (!reserved) continue;
      const result = await this.resume(reserved);
      if (result.accepted === null)
        return {
          message: "La apuesta ya fue procesada. Consultá `/race mybet`.",
        };
      if (!result.accepted) return { message: "⚠️ No tenés saldo suficiente." };
      return {
        race: result.race ?? race,
        bet: replacement,
        message: replacement
          ? undefined
          : `↩️ Apuesta cancelada. Recuperaste ${previous!.amount} monedas.`,
      };
    }
  }

  private async requireWallet(group: string, user: string): Promise<string> {
    const id = await this.store.walletId(group, user);
    if (!id) throw new Error("Race wallet unavailable");
    return id;
  }

  /** A pending operation is immutable. Each effect is a separate atomic write
   * with an ordered marker, so multiple recovery workers can safely finish it. */
  private async resume(
    race: Race,
  ): Promise<{ race: Race | null; accepted: boolean | null }> {
    const operation = race.pending!;
    let accepted = true;
    for (const change of operation.walletChanges) {
      const effect = await this.store.applyWallet(
        change.walletId,
        operation.key,
        change.amount,
      );
      if (effect === "superseded" || effect === "missing") {
        const current = await this.store.get(race._id);
        if (current?.revision !== race.revision)
          return { race: current, accepted: null };
        throw new Error("Pending race wallet effect unavailable");
      }
      if (effect === "insufficient") {
        // Only a bet debit can be rejected. Settlement and identity changes only credit.
        if (
          operation.walletChanges.length !== 1 ||
          operation.identity ||
          operation.finalState
        )
          throw new Error("Unexpected race credit rejection");
        accepted = false;
        break;
      }
    }
    if (accepted) {
      if (operation.bankChange !== 0)
        await this.store.applyBank(operation.key, operation.bankChange);
      if (operation.identity) {
        const { sourceWalletId, from, to } = operation.identity;
        await this.store.moveWallet(
          race.groupWhatsappId,
          sourceWalletId,
          from,
          to,
          operation.key,
        );
      }
    }
    const next: Race = { ...race, bets: accepted ? operation.bets : race.bets };
    delete next.pending;
    if (accepted && operation.finalState)
      complete(next, operation.finalState, this.clock());
    const updated = await this.store.save(race, next);
    return { race: updated ?? (await this.store.get(race._id)), accepted };
  }

  async advance(
    id: string,
    expected?: RaceState,
    forceClose = false,
  ): Promise<Race | null> {
    for (;;) {
      const race = await this.store.get(id);
      if (!race?.active) return race;
      if (expected && race.state !== expected) return null;
      if (race.pending) {
        const resumed = await this.resume(race);
        if (!resumed.race?.active) return resumed.race;
        continue;
      }
      const now = this.clock();
      const beforeResult = ["CREATED", "BETTING", "LOCKED"].includes(
        race.state,
      );
      if (
        beforeResult &&
        (forceClose ||
          !RACE_CONFIG.enabled ||
          !(await this.store.eligible(race.groupWhatsappId)) ||
          now.getTime() - race.closesAt.getTime() >= RACE_CONFIG.abandonMs)
      ) {
        const reserved = await this.reserveFinish(race, "CANCELLED");
        if (!reserved) continue;
        return (await this.resume(reserved)).race;
      }
      const next = { ...race };
      switch (race.state) {
        case "CREATED":
          transition(next, "BETTING");
          break;
        case "BETTING":
          if (now < race.closesAt) return race;
          transition(next, "LOCKED");
          break;
        case "LOCKED":
          next.result = simulateRace(
            race.horses,
            race.seed,
            true,
            race.simulation,
          );
          transition(next, "RUNNING");
          break;
        case "RUNNING":
          transition(next, "SETTLING");
          break;
        case "SETTLING": {
          const reserved = await this.reserveFinish(race, "COMPLETED");
          if (!reserved) continue;
          return (await this.resume(reserved)).race;
        }
        default:
          return race;
      }
      const updated = await this.store.save(race, next);
      if (updated) return updated;
    }
  }

  private async reserveFinish(
    race: Race,
    state: "COMPLETED" | "CANCELLED",
  ): Promise<Race | null> {
    const winner =
      state === "COMPLETED"
        ? race.horses.find(
            (horse) => horse.number === race.result!.finish[0]!.number,
          )!
        : undefined;
    const bets = race.bets.map((bet) => ({
      ...bet,
      payout: winner
        ? bet.horse === winner.number
          ? racePayout(bet.amount, winner)
          : 0
        : bet.amount,
    }));
    const totals = new Map<string, number>();
    for (const bet of bets)
      if (bet.payout > 0)
        totals.set(bet.userJid, (totals.get(bet.userJid) ?? 0) + bet.payout);
    const walletChanges: RaceWalletChange[] = [];
    for (const [user, amount] of totals)
      walletChanges.push({
        walletId: await this.requireWallet(race.groupWhatsappId, user),
        amount,
      });
    const key = await this.store.nextEffect(race);
    if (!key) throw new Error("Race settlement effect unavailable");
    return this.store.save(race, {
      ...race,
      pending: {
        key,
        bets,
        walletChanges,
        bankChange: -bets.reduce((sum, bet) => sum + bet.payout, 0),
        finalState: state,
      },
    });
  }

  /** Rekey outstanding wagers and their wallets through the same journal as bets. */
  async rekey(group: string, from: string, to: string): Promise<boolean> {
    for (;;) {
      const race = await this.store.active(group);
      if (!race) return false;
      if (race.pending) {
        await this.resume(race);
        continue;
      }
      const source = race.bets.find((bet) => bet.userJid === from);
      const sourceWalletId = await this.store.walletId(group, from, false);
      if (!source && !sourceWalletId) return true;
      const target = race.bets.find((bet) => bet.userJid === to);
      const duplicate =
        source &&
        target &&
        ["CREATED", "BETTING", "LOCKED"].includes(race.state);
      const bets = duplicate
        ? race.bets.filter((bet) => bet !== source)
        : race.bets.map((bet) =>
            bet.userJid === from ? { ...bet, userJid: to } : bet,
          );
      const walletChanges: RaceWalletChange[] = duplicate
        ? [
            {
              walletId: sourceWalletId ?? (await this.requireWallet(group, to)),
              amount: source!.amount,
            },
          ]
        : [];
      const key = await this.store.nextEffect(race);
      if (!key) throw new Error("Race identity effect unavailable");
      const operation: RaceOperation = {
        key,
        bets,
        walletChanges,
        bankChange: duplicate ? -source!.amount : 0,
        ...(sourceWalletId ? { identity: { sourceWalletId, from, to } } : {}),
      };
      const reserved = await this.store.save(race, {
        ...race,
        pending: operation,
      });
      if (!reserved) continue;
      await this.resume(reserved);
      // A concurrent reward may have reached the old wallet during the move.
      if (!(await this.store.walletId(group, from, false))) return true;
    }
  }

  /** Drain interrupted writes before cancelling or settling an active race. */
  async closeGroup(group: string): Promise<void> {
    for (;;) {
      const race = await this.store.active(group);
      if (!race) return;
      await this.advance(race._id, undefined, true);
    }
  }
}
