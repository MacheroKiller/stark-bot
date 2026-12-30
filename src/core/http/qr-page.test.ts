import { describe, expect, test } from "bun:test";
import { renderQrPage } from "./qr-page";

describe("renderQrPage", () => {
  test("con QR incluye el SVG y se recarga sola", () => {
    const html = renderQrPage({ status: "qr", qr: "x" }, "<svg>QR</svg>");

    expect(html).toContain("<svg>QR</svg>");
    expect(html).toContain('http-equiv="refresh"');
    expect(html).not.toContain("<script");
  });

  test("conectado no muestra QR ni recarga", () => {
    const html = renderQrPage({ status: "connected" });

    expect(html).toContain("Conectado");
    expect(html).not.toContain("<svg");
    expect(html).not.toContain('http-equiv="refresh"');
  });

  test("esperando avisa y se recarga", () => {
    const html = renderQrPage({ status: "waiting" });

    expect(html).toContain("Esperando el QR");
    expect(html).toContain('http-equiv="refresh"');
  });
});
