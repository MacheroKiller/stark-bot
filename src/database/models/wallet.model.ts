import { Collections } from "../collections";
import type { Wallet } from "../interfaces/wallet.interface";
import { getDb } from "../mongo";

export function getWalletCollection() {
  return getDb().collection<Wallet>(Collections.WALLET);
}
