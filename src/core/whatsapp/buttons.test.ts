import { describe, expect, test } from "bun:test";
import type { NativeFlowButton } from "baileys";
import {
  plainButtonText,
  MAX_QUICK_REPLIES,
  buttonIdFromMessage,
  buttonLabel,
  buttonsFallbackText,
  commandButton,
  groupCommandButton,
  parseCommandButtonId,
  pressedCommandFromMessage,
  validateButtons,
} from "./buttons";

const GROUP = "120363000000000001@g.us";

const quick = (n: number): NativeFlowButton[] =>
  Array.from({ length: n }, (_, i) => ({
    type: "quick_reply",
    id: `x${i}`,
    text: `B${i}`,
  }));

describe("validateButtons", () => {
  test("hasta 10 respuestas rápidas", () => {
    expect(validateButtons(quick(MAX_QUICK_REPLIES)).ok).toBe(true);
    expect(validateButtons(quick(MAX_QUICK_REPLIES + 1)).ok).toBe(false);
    expect(validateButtons([]).ok).toBe(false);
  });

  test("hasta 3 botones de acción y sin mezclar", () => {
    const cta: NativeFlowButton = {
      type: "cta_url",
      text: "Link",
      url: "https://example.com",
    };
    expect(validateButtons([cta, cta, cta]).ok).toBe(true);
    expect(validateButtons([cta, cta, cta, cta]).ok).toBe(false);
    expect(validateButtons([cta, ...quick(1)]).ok).toBe(false);
  });
});

describe("command buttons", () => {
  test("cmd: corre el comando donde se toca", () => {
    const button = commandButton("Aprobar", "/approve 3");
    expect(button).toEqual({
      type: "quick_reply",
      id: "cmd:/approve 3",
      text: "Aprobar",
    });
    expect(parseCommandButtonId("cmd:/approve 3")).toEqual({
      command: "/approve 3",
    });
  });

  test("gcmd: lleva el grupo", () => {
    const button = groupCommandButton("Confirmar", GROUP, "/reset confirm");
    expect("id" in button && button.id).toBe(`gcmd:${GROUP} /reset confirm`);
    expect(parseCommandButtonId(`gcmd:${GROUP} /reset confirm`)).toEqual({
      command: "/reset confirm",
      groupJid: GROUP,
    });
  });

  test("ignora ids ajenos o mal formados", () => {
    expect(parseCommandButtonId("bj:hit")).toBeNull();
    expect(parseCommandButtonId("cmd:approve")).toBeNull();
    expect(parseCommandButtonId("gcmd:no-es-grupo /reset confirm")).toBeNull();
    expect(parseCommandButtonId(`gcmd:${GROUP}`)).toBeNull();
    expect(parseCommandButtonId(undefined)).toBeNull();
  });

  test("recorta etiquetas largas", () => {
    expect(buttonLabel("corta")).toBe("corta");
    const long = buttonLabel("✅ 12. Un nombre de grupo larguísimo");
    expect(Array.from(long)).toHaveLength(20);
    expect(long.endsWith("…")).toBe(true);
  });

  test("texto de respaldo con los comandos", () => {
    expect(
      buttonsFallbackText([
        commandButton("Aprobar", "/approve 3"),
        groupCommandButton("Confirmar", GROUP, "/reset confirm"),
        { type: "quick_reply", id: "bj:hit", text: "Pedir carta" },
      ]),
    ).toBe("• Aprobar: `/approve 3`\n• Confirmar: `/reset confirm`");
  });
});

describe("reading presses", () => {
  const nativeFlowReply = (id: string) => ({
    key: { remoteJid: GROUP, id: "MSG1" },
    message: {
      interactiveResponseMessage: {
        body: { text: "Aprobar" },
        nativeFlowResponseMessage: {
          name: "quick_reply",
          paramsJson: JSON.stringify({ id }),
          version: 3,
        },
      },
    },
  });

  test("lee el id del botón tocado", () => {
    expect(buttonIdFromMessage(nativeFlowReply("bj:hit"))).toBe("bj:hit");
    expect(
      pressedCommandFromMessage(nativeFlowReply("cmd:/help casino")),
    ).toEqual({
      command: "/help casino",
    });
  });

  test("un mensaje normal no es un botón", () => {
    expect(
      buttonIdFromMessage({ key: {}, message: { conversation: "/help" } }),
    ).toBeUndefined();
    expect(pressedCommandFromMessage(null)).toBeNull();
  });
});

describe("plainButtonText", () => {
  test("quita las comillas invertidas del código en línea", () => {
    expect(plainButtonText("`/help group` — ranking · `/q`")).toBe(
      "/help group — ranking · /q",
    );
  });

  test("deja intactos los bloques de código y las comillas sueltas", () => {
    expect(plainButtonText("```\ncode\n```")).toBe("```\ncode\n```");
    expect(plainButtonText("una ` sola")).toBe("una ` sola");
    expect(plainButtonText("`a\nb`")).toBe("`a\nb`");
  });
});
