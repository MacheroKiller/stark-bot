import { Collections } from "../collections";
import type { CasinoBank } from "../interfaces/casino-bank.interface";
import { getDb } from "../mongo";

export function getCasinoBankCollection() {
  return getDb().collection<CasinoBank>(Collections.CASINO_BANK);
}
