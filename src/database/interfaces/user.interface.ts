import type { ObjectId } from "mongodb";

export interface User {
  _id?: ObjectId;
  groupWhatsappId: string;
  whatsappId: string;
  isAdmin: boolean;
  totalMessagesSent: number;
  /** Set while the player is out of the group; their items are kept. */
  leftAt?: Date;
}
