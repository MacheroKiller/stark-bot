import type { Race } from "../../core/casino/race/race.types";
import { Collections } from "../collections";
import { getDb } from "../mongo";

export interface RaceReceipt {
  _id: string;
  groupWhatsappId: string;
  expiresAt: Date;
}

export function getRaceCollection() {
  return getDb().collection<Race>(Collections.RACE);
}

export function getRaceReceiptCollection() {
  return getDb().collection<RaceReceipt>(Collections.RACE_RECEIPT);
}

export async function ensureRaceIndexes(): Promise<void> {
  await getRaceCollection().createIndex(
    { groupWhatsappId: 1 },
    { unique: true, partialFilterExpression: { active: true } },
  );
  await getRaceCollection().createIndex({
    groupWhatsappId: 1,
    completedAt: -1,
  });
  await getRaceCollection().createIndex({
    groupWhatsappId: 1,
    "bets.userJid": 1,
  });
  await getRaceCollection().createIndex({ active: 1, closesAt: 1 });
  await getRaceCollection().createIndex({
    "notification.sent": 1,
    "notification.nextAt": 1,
  });
  await getRaceCollection().createIndex(
    { expiresAt: 1 },
    { expireAfterSeconds: 0 },
  );
  await getRaceReceiptCollection().createIndex(
    { expiresAt: 1 },
    { expireAfterSeconds: 0 },
  );
  await getRaceReceiptCollection().createIndex({ groupWhatsappId: 1 });
}
