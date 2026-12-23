import { Token } from "../../../framework/container";
import type { Race, RaceEffectKey, WalletEffectResult } from "./race.types";

export interface RaceStore {
  eligible(group: string): Promise<boolean>;
  active(group: string): Promise<Race | null>;
  latest(group: string): Promise<Race | null>;
  get(id: string): Promise<Race | null>;
  insert(race: Race): Promise<boolean>;
  /** Atomically replace an unchanged race, assigning its next revision. */
  save(previous: Race, next: Race): Promise<Race | null>;
  remember(group: string, message: string, expiresAt: Date): Promise<boolean>;
  nextEffect(
    race: Race,
    requireEligible?: boolean,
  ): Promise<RaceEffectKey | null>;
  walletId(
    group: string,
    user: string,
    create?: boolean,
  ): Promise<string | null>;
  applyWallet(
    walletId: string,
    key: RaceEffectKey,
    amount: number,
  ): Promise<WalletEffectResult>;
  applyBank(key: RaceEffectKey, amount: number): Promise<void>;
  moveWallet(
    group: string,
    sourceWalletId: string,
    from: string,
    to: string,
    key: RaceEffectKey,
  ): Promise<void>;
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
