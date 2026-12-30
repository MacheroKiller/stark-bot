import { describe, expect, mock, test } from "bun:test";
import type { PairingSnapshot } from "../whatsapp/pairing-state";
import { createQrRequestHandler, startQrServer } from "./qr.server";

const TOKEN = "token-de-prueba";

function setup(snapshot: PairingSnapshot = { status: "qr", qr: "pairing" }) {
  const renderSvg = mock(async (qr: string) => `<svg data-qr="${qr}"></svg>`);
  const handle = createQrRequestHandler({
    token: TOKEN,
    state: { snapshot: () => snapshot },
    renderSvg,
  });
  return { handle, renderSvg };
}

function get(path: string, password?: string) {
  const headers: Record<string, string> = {};
  if (password !== undefined) {
    headers.authorization = `Basic ${Buffer.from(`admin:${password}`).toString("base64")}`;
  }
  return new Request(`http://localhost${path}`, { headers });
}

describe("QR page handler", () => {
  test("sin credenciales pide Basic auth y no genera el QR", async () => {
    const { handle, renderSvg } = setup();

    const response = await handle(get("/qr"));

    expect(response.status).toBe(401);
    expect(response.headers.get("www-authenticate")).toContain("Basic");
    expect(renderSvg).not.toHaveBeenCalled();
  });

  test("con token incorrecto responde 401", async () => {
    const { handle } = setup();

    expect((await handle(get("/qr", "otro"))).status).toBe(401);
  });

  test("con el token muestra el QR sin cache", async () => {
    const { handle, renderSvg } = setup();

    const response = await handle(get("/qr", TOKEN));

    expect(response.status).toBe(200);
    expect(renderSvg).toHaveBeenCalledWith("pairing");
    expect(await response.text()).toContain('data-qr="pairing"');
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("content-security-policy")).toContain(
      "default-src 'none'",
    );
  });

  test("conectado no genera QR", async () => {
    const { handle, renderSvg } = setup({ status: "connected" });

    const response = await handle(get("/qr", TOKEN));

    expect(await response.text()).toContain("Conectado");
    expect(renderSvg).not.toHaveBeenCalled();
  });

  test("/health es público y lo demás es 404", async () => {
    const { handle } = setup();

    expect((await handle(get("/health"))).status).toBe(200);
    expect((await handle(get("/"))).status).toBe(404);
    expect(
      (await handle(new Request("http://localhost/qr", { method: "POST" })))
        .status,
    ).toBe(405);
  });

  test("sin QR_PAGE_TOKEN no abre ningún puerto", () => {
    expect(startQrServer({})).toBeNull();
  });
});
