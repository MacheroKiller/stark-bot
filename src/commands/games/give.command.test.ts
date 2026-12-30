import { beforeEach, describe, expect, mock, test } from "bun:test";
import { FISHING_LOOT, getLootByIndex } from "../../core/games/fishing";
import type { FishingService } from "../../database/services/FishingService/fishing.service";
import { GIVE_USAGE } from "./give.parse";
import { GiveCommand } from "./give.command";

const GROUP = "123456789012345678@g.us";
const OWNER = "573001111111@s.whatsapp.net";
const TARGET = "573002222222@s.whatsapp.net";

const send = mock();
const addFishingXp = mock();
const addFishLoot = mock();
const addEnchantBook = mock();
const setFishingRodWithEnchants = mock();
const setHasAnvil = mock();

const fakeFishing = {
  addFishingXp,
  addFishLoot,
  addEnchantBook,
  setFishingRodWithEnchants,
  setHasAnvil,
} as unknown as FishingService;

function mentionMsg(jid = TARGET) {
  return {
    message: { extendedTextMessage: { contextInfo: { mentionedJid: [jid] } } },
  };
}

async function run(message: string, mentioned = true) {
  await new GiveCommand(fakeFishing, send).execute(
    message,
    GROUP,
    OWNER,
    mentioned ? mentionMsg() : undefined,
  );
  expect(send).toHaveBeenCalledTimes(1);
  return send.mock.calls[0]![1] as string;
}

describe("GiveCommand", () => {
  beforeEach(() => {
    send.mockReset();
    addFishingXp.mockReset().mockResolvedValue({ gained: 100, total: 140 });
    addFishLoot.mockReset().mockResolvedValue({});
    addEnchantBook.mockReset().mockResolvedValue({});
    setFishingRodWithEnchants.mockReset().mockResolvedValue({});
    setHasAnvil.mockReset().mockResolvedValue({});
  });

  test("da XP al mencionado", async () => {
    const text = await run("/give @user xp 100");
    expect(addFishingXp).toHaveBeenCalledWith(GROUP, TARGET, 100);
    expect(text).toContain("100 XP");
    expect(send.mock.calls[0]![2]).toEqual([TARGET]);
  });

  test("da un pez del catálogo", async () => {
    const text = await run("/give @user fish 1 5");
    expect(addFishLoot).toHaveBeenCalledWith(GROUP, TARGET, "raw-cod", 5);
    expect(addEnchantBook).not.toHaveBeenCalled();
    expect(text).toContain("×5");
  });

  test("un número de libro del catálogo va a la bolsa de libros", async () => {
    const index =
      FISHING_LOOT.findIndex((item) => item.id === "book-luck-2") + 1;
    expect(getLootByIndex(index)?.id).toBe("book-luck-2");

    await run(`/give @user fish ${index} 2`);
    expect(addEnchantBook).toHaveBeenCalledWith(
      GROUP,
      TARGET,
      "book-luck-2",
      2,
    );
    expect(addFishLoot).not.toHaveBeenCalled();
  });

  test("da un libro por nombre", async () => {
    await run("/give @user book lure 3 2");
    expect(addEnchantBook).toHaveBeenCalledWith(
      GROUP,
      TARGET,
      "book-lure-3",
      2,
    );
  });

  test("da una caña ya encantada", async () => {
    const text = await run("/give @user rod 6 luck 3 lure 2");
    expect(setFishingRodWithEnchants).toHaveBeenCalledWith(
      GROUP,
      TARGET,
      { id: "rod-netherite", name: "Caña de netherite" },
      { luckOfTheSea: 3, lure: 2 },
    );
    expect(text).toContain("Luck III");
    expect(text).toContain("Lure II");
  });

  test("da el yunque y acepta me", async () => {
    await new GiveCommand(fakeFishing, send).execute(
      "/give me anvil",
      GROUP,
      OWNER,
    );
    expect(setHasAnvil).toHaveBeenCalledWith(GROUP, OWNER);
    expect(send.mock.calls[0]![2]).toEqual([OWNER]);
  });

  test("sin mención o con uso inválido muestra la ayuda", async () => {
    expect(await run("/give @user xp 10", false)).toBe(GIVE_USAGE);
    send.mockReset();
    expect(await run("/give @user")).toBe(GIVE_USAGE);
    expect(addFishingXp).not.toHaveBeenCalled();
  });

  test("número de catálogo inexistente no da nada", async () => {
    const text = await run("/give @user fish 999");
    expect(text).toContain("catálogo");
    expect(addFishLoot).not.toHaveBeenCalled();
  });
});
