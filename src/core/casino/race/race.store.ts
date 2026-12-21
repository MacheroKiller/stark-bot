import { Token } from "../../../framework/container";
import type { Race } from "./race.types";

/** Operations inside one atomic race/economy transaction. */
export interface RaceTransaction {
  eligible(group: string, lock?: boolean): Promise<boolean>;
  active(group: string): Promise<Race | null>;
  latest(group: string): Promise<Race | null>;
  get(id: string): Promise<Race | null>;
  insert(race: Race): Promise<void>;
  save(race: Race): Promise<void>;
  remember(group: string, message: string, expiresAt: Date): Promise<boolean>;
  debit(group: string, user: string, amount: number): Promise<boolean>;
  credit(group: string, user: string, amount: number): Promise<void>;
  bank(amount: number): Promise<void>;
}

export interface RaceStore {
  transaction<T>(work: (tx: RaceTransaction) => Promise<T>): Promise<T>;
  active(group: string): Promise<Race | null>;
  latest(group: string): Promise<Race | null>;
  history(group: string, user?: string): Promise<Race[]>;
  due(now: Date): Promise<Race[]>;
  claimNotification(id: string, now: Date, token: string): Promise<Race | null>;
  finishNotification(
    id: string,
    token: string,
    sent: boolean,
    now: Date,
  ): Promise<void>;
}

export const RACE_STORE = new Token<RaceStore>("Race store");
