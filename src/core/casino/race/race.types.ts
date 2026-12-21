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

export interface Race {
  _id: string;
  groupWhatsappId: string;
  state: RaceState;
  active: boolean;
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
