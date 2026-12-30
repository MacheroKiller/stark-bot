import { beforeEach, describe, expect, mock, test } from "bun:test";
import type { PlayerService } from "../../database/services/PlayerService/player.service";
import type { FishingService } from "../../database/services/FishingService/fishing.service";

const sendMessageToGroup = mock();
const findOrCreatePlayer = mock();
const applyEnchantBook = mock();
const combineEnchantBooks = mock();

mock.module("../../core/whatsapp/send-message", () => ({
  sendMessageToGroup,
}));

const { AnvilCommand } = await import("./anvil.command");

const GROUP = "123-456@g.us";
const SENDER = "573001234567@s.whatsapp.net";

const fakePlayers = { findOrCreatePlayer } as unknown as PlayerService;
const fakeFishing = {
  applyEnchantBook,
  combineEnchantBooks,
} as unknown as FishingService;

type Stack = { id: string; qty: number };

function setPlayer(
  opts: {
    books?: Stack[];
    xp?: number;
    lure?: number;
    hasAnvil?: boolean;
    rod?: boolean;
  } = {},
) {
  findOrCreatePlayer.mockResolvedValue({
    hasAnvil: opts.hasAnvil ?? true,
    fishingXp: opts.xp ?? 500,
    inventory: {
      fishingRod: opts.rod === false ? null : { id: "rod-wood", name: "Caña" },
      enchantBooks: opts.books ?? [],
    },
    rodEnchantments: { luckOfTheSea: 0, lure: opts.lure ?? 0 },
  });
}

async function run(message: string): Promise<string> {
  await new AnvilCommand(fakePlayers, fakeFishing).execute(
    message,
    GROUP,
    SENDER,
  );
  expect(sendMessageToGroup).toHaveBeenCalledTimes(1);
  return sendMessageToGroup.mock.calls[0]![1];
}

describe("AnvilCommand", () => {
  beforeEach(() => {
    sendMessageToGroup.mockReset();
    findOrCreatePlayer.mockReset();
    applyEnchantBook.mockReset().mockResolvedValue({ fishingXp: 7 });
    combineEnchantBooks.mockReset().mockResolvedValue({ fishingXp: 7 });
  });

  test("exige yunque comprado", async () => {
    setPlayer({ hasAnvil: false });
    expect(await run("/anvil")).toContain("yunque");
  });

  test("el menú muestra lo que se puede aplicar y combinar", async () => {
    setPlayer({
      lure: 1,
      books: [
        { id: "book-lure-1", qty: 2 },
        { id: "book-lure-3", qty: 1 },
      ],
    });
    const text = await run("/anvil");
    expect(text).toContain("`/anvil lure 3` · *90 XP*");
    expect(text).toContain("`/anvil combine lure 1` · *20 XP*");
    expect(text).not.toContain("`/anvil lure 1`");
    expect(text).not.toContain("`/anvil combine lure 3`");
  });

  test("aplica el nivel 3 directo sobre una caña sin encantar", async () => {
    setPlayer({ books: [{ id: "book-lure-3", qty: 1 }] });
    const text = await run("/anvil lure 3");

    expect(applyEnchantBook).toHaveBeenCalledWith(
      GROUP,
      SENDER,
      expect.objectContaining({
        id: "book-lure-3",
        kind: "lure",
        level: 3,
        xpCost: 90,
      }),
    );
    expect(text).toContain("Lure III");
    expect(text).toContain("−90 XP");
  });

  test("sin nivel usa el mejor libro que tiene", async () => {
    setPlayer({
      books: [
        { id: "book-lure-1", qty: 1 },
        { id: "book-lure-2", qty: 1 },
      ],
    });
    await run("/anvil lure");
    expect(applyEnchantBook.mock.calls[0]![2].id).toBe("book-lure-2");
  });

  test.each([
    ["sin el libro", {}, "/anvil lure 3", "no tiene"],
    ["sin libros", {}, "/anvil lure", "no tiene libros"],
    [
      "sin XP",
      { books: [{ id: "book-lure-3", qty: 1 }], xp: 89 },
      "/anvil lure 3",
      "XP",
    ],
    [
      "nivel que no mejora",
      { books: [{ id: "book-lure-2", qty: 1 }], lure: 2 },
      "/anvil lure 2",
      "mayor nivel",
    ],
    [
      "sin caña",
      { books: [{ id: "book-lure-1", qty: 1 }], rod: false },
      "/anvil lure 1",
      "caña",
    ],
    ["nivel inválido", {}, "/anvil lure 4", "Uso"],
  ])("no gasta nada: %s", async (_name, player, message, expected) => {
    setPlayer(player);
    expect(await run(message)).toContain(expected);
    expect(applyEnchantBook).not.toHaveBeenCalled();
  });

  test("combina dos libros iguales, incluso sin caña", async () => {
    setPlayer({ books: [{ id: "book-lure-2", qty: 2 }], rod: false });
    const text = await run("/anvil combine lure 2");

    expect(combineEnchantBooks).toHaveBeenCalledWith(GROUP, SENDER, {
      fromId: "book-lure-2",
      qty: 2,
      toId: "book-lure-3",
      xpCost: 45,
    });
    expect(text).toContain("Obtuvo *Libro · Lure III*");
  });

  test.each([
    [
      "un solo libro",
      [{ id: "book-lure-1", qty: 1 }],
      500,
      "/anvil combine lure 1",
      "necesita *2*",
    ],
    [
      "sin XP",
      [{ id: "book-lure-1", qty: 2 }],
      19,
      "/anvil combine lure 1",
      "XP",
    ],
    [
      "nivel máximo",
      [{ id: "book-lure-3", qty: 2 }],
      500,
      "/anvil combinar lure 3",
      "máximo",
    ],
    [
      "sin nivel",
      [{ id: "book-lure-1", qty: 2 }],
      500,
      "/anvil combine lure",
      "Uso",
    ],
  ])("no combina: %s", async (_name, books, xp, message, expected) => {
    setPlayer({ books, xp });
    expect(await run(message)).toContain(expected);
    expect(combineEnchantBooks).not.toHaveBeenCalled();
  });

  test("avisa si el inventario cambió a mitad de camino", async () => {
    setPlayer({ books: [{ id: "book-lure-1", qty: 2 }] });
    combineEnchantBooks.mockResolvedValue(null);
    expect(await run("/anvil combine lure 1")).toContain("No se gastó nada");
  });
});
