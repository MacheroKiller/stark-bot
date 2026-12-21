/** Ordered operation identifier within a group's database lifetime. */
export interface RaceEffectKey {
  scope: string;
  sequence: number;
}

export type WalletEffectResult =
  "applied" | "insufficient" | "superseded" | "missing";

export type RaceState =
  | "CREATED"
  | "BETTING"
  | "LOCKED"
  | "RUNNING"
  | "SETTLING"
  | "COMPLETED"
  | "CANCELLED";

export interface Horse {
  number: number;
  name: string;
  color: string;
  emoji: string;
  speed: number;
  stamina: number;
  acceleration: number;
  consistency: number;
  probability: number;
  multiplier: number;
}

export interface RaceSnapshot {
  time: number;
  positions: number[];
  speeds: number[];
  finished: number[];
}

export interface Finish {
  number: number;
  time: number;
}

export interface SimulationRules {
  distance: number;
  stepSeconds: number;
  maxSimulationSeconds: number;
}

export interface RaceResult {
  distance: number;
  snapshots: RaceSnapshot[];
  finish: Finish[];
}

export interface RaceBet {
  userJid: string;
  horse: number;
  amount: number;
  payout?: number;
}

export interface RaceWalletChange {
  walletId: string;
  amount: number;
}

/** Persisted before any wallet or bank changes; workers can finish it after a crash. */
export interface RaceOperation {
  key: RaceEffectKey;
  bets: RaceBet[];
  walletChanges: RaceWalletChange[];
  bankChange: number;
  finalState?: "COMPLETED" | "CANCELLED";
  identity?: { sourceWalletId: string; from: string; to: string };
}

export interface Race {
  _id: string;
  groupWhatsappId: string;
  state: RaceState;
  active: boolean;
  revision?: number;
  pending?: RaceOperation;
  createdAt: Date;
  closesAt: Date;
  completedAt?: Date;
  expiresAt?: Date;
  seed: number;
  simulation: SimulationRules;
  horses: Horse[];
  bets: RaceBet[];
  result?: RaceResult;
  notification?: {
    kind: "result" | "cancelled";
    nextAt: Date;
    attempts: number;
    token?: string;
    sent?: boolean;
  };
}
