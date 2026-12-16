import { describe, expect, test } from "bun:test";
import {
  clearStickerPending,
  hasStickerPending,
  setStickerPending,
} from "./sticker.pending";

describe("sticker pending", () => {
  test("set / has / clear", () => {
    const group = "120363@g.us";
    const user = "111@lid";

    clearStickerPending(group, user);
    expect(hasStickerPending(group, user)).toBe(false);

    setStickerPending(group, user);
    expect(hasStickerPending(group, user)).toBe(true);

    clearStickerPending(group, user);
    expect(hasStickerPending(group, user)).toBe(false);
  });
});
