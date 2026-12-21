import { describe, expect, test } from "bun:test";
import {
  classifyInvokeCallEnd,
  invokeCallEndText,
} from "./invoke-call-end";

describe("classifyInvokeCallEnd", () => {
  test("rechazo mientras suena", () => {
    expect(
      classifyInvokeCallEnd({
        previousStatus: "ringing",
        endReason: { by: "peer", reason: "declined" },
      }),
    ).toBe("rejected");
    expect(
      classifyInvokeCallEnd({
        previousStatus: "offering",
        endReason: { by: "peer" },
      }),
    ).toBe("rejected");
  });

  test("cuelgue después de atender", () => {
    expect(
      classifyInvokeCallEnd({
        previousStatus: "active",
        endReason: { by: "peer", reason: "terminate" },
      }),
    ).toBe("hung_up");
    expect(
      classifyInvokeCallEnd({
        previousStatus: "connecting",
        endReason: { by: "peer" },
      }),
    ).toBe("hung_up");
  });

  test("no avisa si cuelga el bot o se cae la conexión", () => {
    expect(
      classifyInvokeCallEnd({
        previousStatus: "ringing",
        endReason: { by: "local" },
      }),
    ).toBeNull();
    expect(
      classifyInvokeCallEnd({
        previousStatus: "active",
        endReason: { by: "connection" },
      }),
    ).toBeNull();
  });
});

describe("invokeCallEndText", () => {
  test("usa el texto de rechazo o cuelgue", () => {
    expect(invokeCallEndText("rejected", "@ana")).toBe(
      "📵 @ana rechazó la llamada.",
    );
    expect(invokeCallEndText("hung_up", "@ana")).toBe(
      "📴 @ana colgó la llamada.",
    );
  });
});
