import { beforeEach, describe, expect, mock, test } from "bun:test";
import { FISHING_LOOT } from "../../core/games/fishing";
import { parseCommandButtonId } from "../../core/whatsapp/buttons";
import type { SendButtonsOptions } from "../../core/whatsapp/send-buttons";
import type { PlayerService } from "../../database/services/PlayerService/player.service";
import type { FishingService } from "../../database/services/FishingService/fishing.service";
import {
  clearPendingConfirmation,
  listPendingConfirmations,
} from "../../shared/utils/pendingConfirmationStore/pendingConfirmationStore";

const sendMessageToGroup = mock();
const sendButtons = mock(
  async (_jid: string, _options: SendButtonsOptions) => true,
);
const findOrCreatePlayer = mock();
const removeFishLoot = mock();
const addFishLoot = mock();
const removeEnchantBook = mock();
const addEnchantBook = mock();

mock.module("../../core/whatsapp/send-message", () => ({
  sendMessageToGroup,
}));

const { TradeCommand } = await import("./trade.command");

const GROUP = "123-456@g.us";
const A = "111@lid";
const B = "222@lid";

function mention(jid: string) {
  return {
    message: {
      extendedTextMessage: { contextInfo: { mentionedJid: [jid] } },
    },
  } as never;
}

/** Command run by the button of the last message whose label has `text`. */
function button(text: string): string {
  const options = sendButtons.mock.calls.at(-1)![1];
  for (const b of options.buttons) {
    if ("type" in b && b.type === "quick_reply" && b.text!.includes(text)) {
      return parseCommandButtonId(b.id)!.command;
    }
  }
  throw new Error(`no button "${text}"`);
}

const lastText = () => sendMessageToGroup.mock.calls.at(-1)![1] as string;
const lastBody = () => sendButtons.mock.calls.at(-1)![1].body;

function player(fish: { id: string; qty: number }[]) {
  return {
    inventory: { fish, enchantBooks: [] as { id: string; qty: number }[] },
  };
}

describe("TradeCommand", () => {
  const players = { findOrCreatePlayer } as unknown as PlayerService;
  const fishing = {
    removeFishLoot,
    addFishLoot,
    removeEnchantBook,
    addEnchantBook,
  } as unknown as FishingService;

  beforeEach(() => {
    sendMessageToGroup.mockReset();
    sendButtons.mockClear();
    findOrCreatePlayer.mockReset();
    removeFishLoot.mockReset();
    addFishLoot.mockReset();
    removeEnchantBook.mockReset();
    addEnchantBook.mockReset();
    for (const row of listPendingConfirmations("trade:")) {
      clearPendingConfirmation(row.key);
    }
  });

  test("quien ofreció no puede aceptar su propia oferta", async () => {
    findOrCreatePlayer.mockResolvedValue(player([{ id: "raw-cod", qty: 5 }]));
    const command = new TradeCommand(players, fishing, sendButtons);
    await command.execute("/trade @b 1 3", GROUP, A, mention(B));
    await command.execute("/trade accept", GROUP, A);

    expect(removeFishLoot).not.toHaveBeenCalled();
    expect(sendMessageToGroup.mock.calls.at(-1)![1]).toContain(
      "aceptar el otro",
    );
    expect(listPendingConfirmations("trade:")).toHaveLength(1);
  });

  test("el otro acepta sin dar nada a cambio", async () => {
    findOrCreatePlayer.mockResolvedValue(player([{ id: "raw-cod", qty: 5 }]));
    removeFishLoot.mockResolvedValue({});
    const command = new TradeCommand(players, fishing, sendButtons);
    await command.execute("/trade @b 1 3", GROUP, A, mention(B));
    await command.execute("/trade accept", GROUP, B);

    expect(removeFishLoot.mock.calls).toEqual([[GROUP, A, "raw-cod", 3]]);
    expect(addFishLoot.mock.calls).toEqual([[GROUP, B, "raw-cod", 3]]);
    expect(sendMessageToGroup.mock.calls.at(-1)![1]).toContain("🎁");
    expect(listPendingConfirmations("trade:")).toHaveLength(0);
  });

  test("un tercero no puede quedarse con la oferta", async () => {
    findOrCreatePlayer.mockResolvedValue(player([{ id: "raw-cod", qty: 5 }]));
    const command = new TradeCommand(players, fishing, sendButtons);
    await command.execute("/trade @b 1 3", GROUP, A, mention(B));
    await command.execute("/trade accept", GROUP, "333@lid");

    expect(removeFishLoot).not.toHaveBeenCalled();
    expect(listPendingConfirmations("trade:")).toHaveLength(1);
  });

  test("si falla la entrega, el ítem vuelve a su dueño", async () => {
    findOrCreatePlayer.mockResolvedValue(player([{ id: "raw-cod", qty: 5 }]));
    removeFishLoot.mockResolvedValue({});
    addFishLoot.mockRejectedValueOnce(new Error("db")).mockResolvedValue({});
    const command = new TradeCommand(players, fishing, sendButtons);
    await command.execute("/trade @b 1 3", GROUP, A, mention(B));
    await command.execute("/trade accept", GROUP, B);

    expect(addFishLoot.mock.calls.at(-1)).toEqual([GROUP, A, "raw-cod", 3]);
  });

  test("accept intercambia las dos ofertas", async () => {
    findOrCreatePlayer.mockImplementation(
      async (_group: string, jid: string) => {
        if (jid === A) return player([{ id: "raw-cod", qty: 5 }]);
        return player([{ id: "raw-salmon", qty: 2 }]);
      },
    );
    removeFishLoot.mockResolvedValue({});
    addFishLoot.mockResolvedValue({});

    const command = new TradeCommand(players, fishing, sendButtons);
    await command.execute("/trade @b 1 3", GROUP, A, mention(B));
    await command.execute("/trade @a 2 1", GROUP, B, mention(A));
    await command.execute("/trade accept", GROUP, A);

    expect(removeFishLoot).toHaveBeenCalledWith(GROUP, A, "raw-cod", 3);
    expect(removeFishLoot).toHaveBeenCalledWith(GROUP, B, "raw-salmon", 1);
    expect(addFishLoot).toHaveBeenCalledWith(GROUP, B, "raw-cod", 3);
    expect(addFishLoot).toHaveBeenCalledWith(GROUP, A, "raw-salmon", 1);
  });

  test("rechaza una cantidad que no tenés", async () => {
    findOrCreatePlayer.mockResolvedValue(player([{ id: "raw-cod", qty: 1 }]));
    const command = new TradeCommand(players, fishing, sendButtons);
    await command.execute("/trade @b 1 9", GROUP, A, mention(B));

    expect(sendMessageToGroup.mock.calls[0]![1]).toContain("No tenés");
    expect(listPendingConfirmations("trade:")).toHaveLength(0);
  });

  test("si al aceptar ya no alcanza, devuelve lo tomado", async () => {
    findOrCreatePlayer.mockImplementation(
      async (_group: string, jid: string) => {
        if (jid === A) return player([{ id: "raw-cod", qty: 5 }]);
        return player([{ id: "raw-salmon", qty: 2 }]);
      },
    );
    removeFishLoot.mockImplementation(async (_group: string, jid: string) =>
      jid === A ? {} : null,
    );
    addFishLoot.mockResolvedValue({});

    const command = new TradeCommand(players, fishing, sendButtons);
    await command.execute("/trade @b 1 3", GROUP, A, mention(B));
    await command.execute("/trade @a 2 1", GROUP, B, mention(A));
    await command.execute("/trade accept", GROUP, A);

    expect(addFishLoot).toHaveBeenCalledWith(GROUP, A, "raw-cod", 3);
    expect(addFishLoot).not.toHaveBeenCalledWith(GROUP, A, "raw-salmon", 1);
  });

  describe("con botones", () => {
    beforeEach(() => {
      findOrCreatePlayer.mockImplementation(async (_g: string, jid: string) =>
        jid === A
          ? player([{ id: "raw-cod", qty: 7 }])
          : player([{ id: "raw-salmon", qty: 2 }]),
      );
      removeFishLoot.mockResolvedValue({});
      addFishLoot.mockResolvedValue({});
    });

    test("elegir ítem y cantidad, y el otro acepta", async () => {
      const command = new TradeCommand(players, fishing, sendButtons);
      await command.execute("/trade @b", GROUP, A, mention(B));
      expect(lastBody()).toContain("Bacalao crudo · x7");
      await command.execute(button("Bacalao"), GROUP, A);
      expect(() => button("x10")).toThrow();
      await command.execute(button("x5"), GROUP, A);
      await command.execute(button("Aceptar"), GROUP, B);

      expect(removeFishLoot.mock.calls).toEqual([[GROUP, A, "raw-cod", 5]]);
      expect(addFishLoot.mock.calls).toEqual([[GROUP, B, "raw-cod", 5]]);
    });

    test("dar algo a cambio: intercambia cuando acepta quien ofreció", async () => {
      const command = new TradeCommand(players, fishing, sendButtons);
      await command.execute("/trade @b 1 3", GROUP, A, mention(B));
      await command.execute(button("Dar algo"), GROUP, B);
      await command.execute(button("Salmón"), GROUP, B);
      await command.execute(button("Todo"), GROUP, B);
      expect(lastBody()).toContain("a cambio de *Bacalao crudo x3*");
      expect(removeFishLoot).not.toHaveBeenCalled();

      await command.execute(button("Aceptar"), GROUP, A);
      expect(addFishLoot).toHaveBeenCalledWith(GROUP, B, "raw-cod", 3);
      expect(addFishLoot).toHaveBeenCalledWith(GROUP, A, "raw-salmon", 2);
    });

    test("los @ van en un mensaje normal, antes del de botones", async () => {
      const order: string[] = [];
      sendMessageToGroup.mockImplementation(
        async () => void order.push("texto"),
      );
      sendButtons.mockImplementation(async () => {
        order.push("botones");
        return true;
      });
      const command = new TradeCommand(players, fishing, sendButtons);
      await command.execute("/trade @b", GROUP, A, mention(B));
      await command.execute(button("Bacalao"), GROUP, A);
      await command.execute(button("x1"), GROUP, A);
      await command.execute("/trade", GROUP, B);

      expect(order).toEqual(Array(4).fill(["texto", "botones"]).flat());
      for (const [, options] of sendButtons.mock.calls) {
        expect(options.body).not.toContain("@");
        expect(options.mentions).toBeUndefined();
      }
      const [, text, mentions] = sendMessageToGroup.mock.calls[2]!;
      expect(text).toContain("@111 le ofrece *Bacalao crudo x1* a @222");
      expect(mentions).toEqual([A, B]);
    });

    test("otra persona no puede usar los botones", async () => {
      const command = new TradeCommand(players, fishing, sendButtons);
      await command.execute("/trade @b", GROUP, A, mention(B));
      await command.execute(button("Bacalao"), GROUP, B);
      expect(lastText()).toContain("no son tuyos");

      await command.execute("/trade @b 1 3", GROUP, A, mention(B));
      for (const jid of [A, "333@lid"]) {
        await command.execute(button("Aceptar"), GROUP, jid);
        expect(lastText()).toContain("no es para vos");
      }
      await command.execute(button("Rechazar"), GROUP, "333@lid");
      expect(removeFishLoot).not.toHaveBeenCalled();
      expect(listPendingConfirmations("trade:")).toHaveLength(1);
    });

    test("un botón viejo no acepta una oferta nueva", async () => {
      const command = new TradeCommand(players, fishing, sendButtons);
      await command.execute("/trade @b 1 3", GROUP, A, mention(B));
      const old = button("Aceptar");
      await command.execute("/trade @b 1 1", GROUP, A, mention(B));
      await command.execute(old, GROUP, B);

      expect(lastText()).toContain("ya no está");
      expect(removeFishLoot).not.toHaveBeenCalled();
    });

    test("tocar dos veces Aceptar entrega una sola vez", async () => {
      const command = new TradeCommand(players, fishing, sendButtons);
      await command.execute("/trade @b 1 3", GROUP, A, mention(B));
      const accept = button("Aceptar");
      await Promise.all([
        command.execute(accept, GROUP, B),
        command.execute(accept, GROUP, B),
      ]);
      expect(addFishLoot).toHaveBeenCalledTimes(1);
    });

    test("rechazar un cambio borra las dos ofertas", async () => {
      const command = new TradeCommand(players, fishing, sendButtons);
      await command.execute("/trade @b 1 3", GROUP, A, mention(B));
      await command.execute("/trade @a 2 1", GROUP, B, mention(A));
      await command.execute(button("Rechazar"), GROUP, A);
      expect(listPendingConfirmations("trade:")).toHaveLength(0);
    });

    test("/trade muestra las ofertas recibidas con su botón", async () => {
      const command = new TradeCommand(players, fishing, sendButtons);
      await command.execute("/trade @b 1 3", GROUP, A, mention(B));
      await command.execute("/trade", GROUP, B);
      await command.execute(button("Bacalao"), GROUP, B);
      expect(addFishLoot).toHaveBeenCalledWith(GROUP, B, "raw-cod", 3);
    });

    test("con muchos ítems pagina sin pasar el límite de botones", async () => {
      findOrCreatePlayer.mockResolvedValue(
        player(FISHING_LOOT.slice(0, 17).map(({ id }) => ({ id, qty: 1 }))),
      );
      const command = new TradeCommand(players, fishing, sendButtons);
      await command.execute("/trade @b", GROUP, A, mention(B));
      await command.execute(button("Más"), GROUP, A);
      expect(lastBody()).toContain("*9.*");
      expect(sendButtons.mock.calls.at(-1)![1].buttons).toHaveLength(10);
      await command.execute(button("Más"), GROUP, A);
      expect(lastBody()).toContain("*17.*");
      expect(() => button("Más")).toThrow();
    });
  });
});
