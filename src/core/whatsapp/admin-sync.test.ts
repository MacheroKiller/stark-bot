import { describe, expect, mock, test } from "bun:test";
import type { GroupMetadata } from "baileys";
import { syncGroupAdmins, type AdminSyncDeps } from "./admin-sync";

function group(
  id: string,
  participants: {
    id: string;
    phoneNumber?: string;
    admin?: "admin" | "superadmin" | null;
  }[],
): GroupMetadata {
  return { id, subject: id, participants } as unknown as GroupMetadata;
}

function makeDeps(
  groups: GroupMetadata[],
  overrides: Partial<AdminSyncDeps> = {},
) {
  const setAdminStatus = mock(
    async (_groupJid: string, _updates: unknown[]): Promise<void> => {},
  );
  const revokeAdminsExcept = mock(
    async (_groupJid: string, _adminIds: string[]): Promise<number> => 0,
  );
  const mergeIdentities = mock(
    async (_groupJid: string, _pairs: unknown[]): Promise<void> => {},
  );
  const deps: AdminSyncDeps = {
    fetchGroups: async () => Object.fromEntries(groups.map((g) => [g.id, g])),
    isRegistered: async () => true,
    isAllowed: () => true,
    userService: { setAdminStatus, revokeAdminsExcept } as any,
    mergeIdentities,
    ...overrides,
  };
  return { deps, setAdminStatus, revokeAdminsExcept, mergeIdentities };
}

describe("syncGroupAdmins", () => {
  test("escribe el estado admin de cada participante y revoca al resto", async () => {
    const { deps, setAdminStatus, revokeAdminsExcept } = makeDeps([
      group("g1@g.us", [
        { id: "a@s.whatsapp.net", admin: "superadmin" },
        { id: "b@s.whatsapp.net", admin: "admin" },
        { id: "c@s.whatsapp.net", admin: null },
        { id: "d@s.whatsapp.net" },
      ]),
    ]);

    const result = await syncGroupAdmins(deps);

    expect(result).toEqual({ synced: 1, failed: 0 });
    expect(setAdminStatus).toHaveBeenCalledWith("g1@g.us", [
      { whatsappId: "a@s.whatsapp.net", isAdmin: true },
      { whatsappId: "b@s.whatsapp.net", isAdmin: true },
      { whatsappId: "c@s.whatsapp.net", isAdmin: false },
      { whatsappId: "d@s.whatsapp.net", isAdmin: false },
    ]);
    expect(revokeAdminsExcept).toHaveBeenCalledWith("g1@g.us", [
      "a@s.whatsapp.net",
      "b@s.whatsapp.net",
    ]);
  });

  test("en grupos LID guarda admins por teléfono y une los datos del LID", async () => {
    const lid = "555555555555555@lid";
    const phone = "573000000005@s.whatsapp.net";
    const { deps, setAdminStatus, revokeAdminsExcept, mergeIdentities } =
      makeDeps([
        group("g1@g.us", [{ id: lid, phoneNumber: phone, admin: "admin" }]),
      ]);

    await syncGroupAdmins(deps);

    expect(mergeIdentities).toHaveBeenCalledWith("g1@g.us", [{ lid, phone }]);
    expect(setAdminStatus).toHaveBeenCalledWith("g1@g.us", [
      { whatsappId: phone, isAdmin: true },
    ]);
    expect(revokeAdminsExcept).toHaveBeenCalledWith("g1@g.us", [phone]);
  });

  test("omite grupos no registrados o no permitidos en el entorno", async () => {
    const { deps, setAdminStatus } = makeDeps(
      [
        group("ok@g.us", [{ id: "a", admin: "admin" }]),
        group("unregistered@g.us", [{ id: "a", admin: "admin" }]),
        group("blocked@g.us", [{ id: "a", admin: "admin" }]),
      ],
      {
        isRegistered: async (jid) => jid !== "unregistered@g.us",
        isAllowed: (jid) => jid !== "blocked@g.us",
      },
    );

    const result = await syncGroupAdmins(deps);

    expect(result).toEqual({ synced: 1, failed: 0 });
    expect(setAdminStatus).toHaveBeenCalledTimes(1);
    expect(setAdminStatus.mock.calls[0]![0]).toBe("ok@g.us");
  });

  test("un error en un grupo no detiene los demás", async () => {
    const { deps, setAdminStatus } = makeDeps([
      group("bad@g.us", [{ id: "a", admin: "admin" }]),
      group("good@g.us", [{ id: "b", admin: "admin" }]),
    ]);
    setAdminStatus.mockImplementationOnce(async () => {
      throw new Error("boom");
    });

    const result = await syncGroupAdmins(deps);

    expect(result).toEqual({ synced: 1, failed: 1 });
    expect(setAdminStatus).toHaveBeenCalledTimes(2);
  });
});
