import type { WASocket } from "baileys";
import { Token } from "../../framework/container";

export type TextSender = (
  group: string,
  text: string,
  mentions?: string[],
) => Promise<unknown>;
export type SocketProvider = () => WASocket;
export type GifSender = (
  group: string,
  video: Buffer,
  caption?: string,
  mentions?: string[],
) => Promise<void>;

export const TEXT_SENDER = new Token<TextSender>("WhatsApp text sender");
export const WHATSAPP_SOCKET = new Token<SocketProvider>(
  "WhatsApp socket provider",
);
export const GIF_SENDER = new Token<GifSender>("WhatsApp GIF sender");
