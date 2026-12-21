import { beforeEach, describe, expect, mock, test } from "bun:test";
import type { UserService } from "../../database/services/UserService/user.service";
import {
  clearPendingConfirmation,
  listPendingConfirmations,
} from "../../shared/utils/pendingConfirmationStore/pendingConfirmationStore";

const sendMessageToGroup = mock();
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

function player(fish: { id: string; qty: number }[]) {
  return {
    inventory: { fish, enchantBooks: [] as { id: string; qty: number }[] },
  };
}

describe("TradeCommand", () => {
  const users = {
    findOrCreatePlayer,
    removeFishLoot,
    addFishLoot,
    removeEnchantBook,
    addEnchantBook,
  } as unknown as UserService;

  beforeEach(() => {
    sendMessageToGroup.mockReset();
    findOrCreatePlayer.mockReset();
    removeFishLoot.mockReset();
    addFishLoot.mockReset();
    removeEnchantBook.mockReset();
    addEnchantBook.mockReset();
    for (const row of listPendingConfirmations("trade:")) {
      clearPendingConfirmation(row.key);
    }
  });

  test("no mueve nada si solo uno ofreció", async () => {
    findOrCreatePlayer.mockResolvedValue(player([{ id: "raw-cod", qty: 5 }]));
    const command = new TradeCommand(users);
    await command.execute("/trade @b 1 3", GROUP, A, mention(B));
    await command.execute("/trade accept", GROUP, A);

    expect(removeFishLoot).not.toHaveBeenCalled();
    expect(sendMessageToGroup.mock.calls.at(-1)![1]).toContain(
      "Falta la oferta",
    );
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

    const command = new TradeCommand(users);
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
    const command = new TradeCommand(users);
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

    const command = new TradeCommand(users);
    await command.execute("/trade @b 1 3", GROUP, A, mention(B));
    await command.execute("/trade @a 2 1", GROUP, B, mention(A));
    await command.execute("/trade accept", GROUP, A);

    expect(addFishLoot).toHaveBeenCalledWith(GROUP, A, "raw-cod", 3);
    expect(addFishLoot).not.toHaveBeenCalledWith(GROUP, A, "raw-salmon", 1);
  });
});
