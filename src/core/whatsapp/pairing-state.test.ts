import { describe, expect, test } from "bun:test";
import { PairingState, QR_MAX_AGE_MS } from "./pairing-state";

describe("PairingState", () => {
  test("empieza esperando", () => {
    expect(new PairingState(() => 0).snapshot()).toEqual({ status: "waiting" });
  });

  test("muestra el último QR mientras no venza", () => {
    let now = 1_000;
    const state = new PairingState(() => now);
    state.setQr("qr-1");
    state.setQr("qr-2");

    expect(state.snapshot()).toEqual({ status: "qr", qr: "qr-2" });

    now += QR_MAX_AGE_MS + 1;
    expect(state.snapshot()).toEqual({ status: "waiting" });
  });

  test("al conectar descarta el QR", () => {
    const state = new PairingState(() => 0);
    state.setQr("qr-1");
    state.setConnected();

    expect(state.snapshot()).toEqual({ status: "connected" });

    state.setDisconnected();
    expect(state.snapshot()).toEqual({ status: "waiting" });
  });
});
