import { beforeEach, describe, expect, mock, test } from "bun:test";
import type { CasinoBankService } from "../../database/services/CasinoBankService/casino-bank.service";
import type { GroupService } from "../../database/services/GroupService/group.service";
import type { RaceService } from "../../core/casino/race/race.service";
import { CasinoCommand } from "./casino.command";

const GROUP = "123456789012345678@g.us";
const ADMIN = "573001234567@s.whatsapp.net";

const send = mock();
const findByWhatsappId = mock();
const setCasinoEnabled = mock();
const closeGroup = mock();
const resetWithCapital = mock();

const fakeGroups = {
  findByWhatsappId,
  setCasinoEnabled,
  isCasinoEnabled: (group: { casinoEnabled?: boolean } | null) =>
    group?.casinoEnabled === true,
} as unknown as GroupService;

const fakeRaces = {
  closeGroup,
} as unknown as Pick<RaceService, "closeGroup">;

const fakeBank = {
  resetWithCapital,
} as unknown as CasinoBankService;

describe("CasinoCommand enable/disable", () => {
  beforeEach(() => {
    send.mockReset();
    findByWhatsappId.mockReset();
    setCasinoEnabled.mockReset();
    closeGroup.mockReset();
    resetWithCapital.mockReset();
    setCasinoEnabled.mockResolvedValue({});
    closeGroup.mockResolvedValue(undefined);
  });

  test("enable only turns the casino on", async () => {
    findByWhatsappId.mockResolvedValue({
      whatsappId: GROUP,
      casinoEnabled: false,
    });

    await new CasinoCommand(fakeRaces, fakeGroups, fakeBank, send).execute(
      "/casino enable",
      GROUP,
      ADMIN,
    );

    expect(setCasinoEnabled).toHaveBeenCalledWith(GROUP, true);
    expect(resetWithCapital).not.toHaveBeenCalled();
    expect(closeGroup).not.toHaveBeenCalled();
    expect(send).toHaveBeenCalledWith(GROUP, "🎰 Casino activado.");
  });
});
