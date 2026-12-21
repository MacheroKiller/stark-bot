import { beforeEach, describe, expect, mock, test } from "bun:test";
import type { GlobalCommandConfigService } from "../../database/services/GlobalCommandConfigService/globalCommandConfig.service";
import type { GroupService } from "../../database/services/GroupService/group.service";
import type { UserService } from "../../database/services/UserService/user.service";

const sendMessageToGroup = mock();

mock.module("../../core/whatsapp/send-message", () => ({
  sendMessageToGroup,
}));

const { HelpCommand } = await import("./help.command");

const GROUP = "123-456@g.us";
const SENDER = "573001234567@s.whatsapp.net";
const OWNER = "owner-test@lid";

const findByWhatsappId = mock();
const findUser = mock();
const findAll = mock();
const sendButtons = mock();

const fakeGroups = { findByWhatsappId } as unknown as GroupService;
const fakeUsers = { findUser } as unknown as UserService;
const fakeConfigs = { findAll } as unknown as GlobalCommandConfigService;

function command() {
  return new HelpCommand(fakeGroups, fakeConfigs, fakeUsers, sendButtons, []);
}

describe("HelpCommand", () => {
  beforeEach(() => {
    sendMessageToGroup.mockReset();
    sendButtons.mockReset().mockResolvedValue(false);
    findByWhatsappId.mockReset();
    findUser.mockReset();
    findAll.mockReset();
    findByWhatsappId.mockResolvedValue({
      whatsappId: GROUP,
      name: "grupo",
      status: "approved",
      casinoEnabled: true,
    });
    findUser.mockResolvedValue({ isAdmin: false });
    findAll.mockResolvedValue([]);
    process.env.OWNER_WHATSAPP_IDS = OWNER;
  });

  test("/help muestra el índice de secciones", async () => {
    await command().execute("/help", GROUP, SENDER);

    const text = sendMessageToGroup.mock.calls[0]![1] as string;
    expect(text).toContain("*Stark Bot*");
    expect(text).toContain("/help group");
    expect(text).toContain("/help casino");
    expect(text).not.toContain("`/mute");
  });

  test("/help manda un botón por sección visible", async () => {
    sendButtons.mockResolvedValue(true);
    await command().execute("/help", GROUP, SENDER);

    expect(sendMessageToGroup).not.toHaveBeenCalled();
    const [jid, options] = sendButtons.mock.calls[0]!;
    expect(jid).toBe(GROUP);
    expect(options.body).toContain("*Stark Bot*");
    const ids = options.buttons.map((b: { id: string }) => b.id);
    expect(ids).toContain("cmd:/help group");
    expect(ids).toContain("cmd:/help casino");
    expect(ids).not.toContain("cmd:/help admin");
    expect(ids).not.toContain("cmd:/help owner");
  });

  test("/help group muestra la sección", async () => {
    await command().execute("/help group", GROUP, SENDER);

    const text = sendMessageToGroup.mock.calls[0]![1] as string;
    expect(text).toContain("*Grupo*");
    expect(text).toContain("/ping");
    expect(text).toContain("/findtop");
  });

  test("/help admin se niega a un miembro", async () => {
    await command().execute("/help admin", GROUP, SENDER);

    const text = sendMessageToGroup.mock.calls[0]![1] as string;
    expect(text).toContain("solo para administradores");
    expect(text).toContain("*Stark Bot*");
  });

  test("/help admin se muestra a un admin", async () => {
    findUser.mockResolvedValue({ isAdmin: true });
    await command().execute("/help admin", GROUP, SENDER);

    const text = sendMessageToGroup.mock.calls[0]![1] as string;
    expect(text).toContain("*Admin*");
    expect(text).toContain("/mute");
  });

  test("/help desconocido devuelve el índice", async () => {
    await command().execute("/help pizza", GROUP, SENDER);

    const text = sendMessageToGroup.mock.calls[0]![1] as string;
    expect(text).toContain("No reconozco esa sección.");
    expect(text).toContain("/help shop");
  });
});
