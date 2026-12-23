import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { clearIdentityMap, learnIdentity } from "../jid/identity-map";
import { getOwnerJids, isOwner } from "./owner";

const ORIGINAL_ENV = process.env.OWNER_WHATSAPP_IDS;

describe("getOwnerJids", () => {
  afterEach(() => {
    process.env.OWNER_WHATSAPP_IDS = ORIGINAL_ENV;
  });

  test("parsea una lista separada por comas", () => {
    process.env.OWNER_WHATSAPP_IDS =
      "573001111111@s.whatsapp.net,573002222222@s.whatsapp.net";

    expect(getOwnerJids()).toEqual([
      "573001111111@s.whatsapp.net",
      "573002222222@s.whatsapp.net",
    ]);
  });

  test("recorta espacios alrededor de cada JID", () => {
    process.env.OWNER_WHATSAPP_IDS =
      " 573001111111@s.whatsapp.net , 573002222222@s.whatsapp.net ";

    expect(getOwnerJids()).toEqual([
      "573001111111@s.whatsapp.net",
      "573002222222@s.whatsapp.net",
    ]);
  });

  test("descarta entradas vacías (comas de más, trailing comma)", () => {
    process.env.OWNER_WHATSAPP_IDS = "573001111111@s.whatsapp.net,,";

    expect(getOwnerJids()).toEqual(["573001111111@s.whatsapp.net"]);
  });

  test("devuelve un array vacío si la variable no está seteada", () => {
    delete process.env.OWNER_WHATSAPP_IDS;

    expect(getOwnerJids()).toEqual([]);
  });
});

describe("isOwner", () => {
  beforeEach(() => {
    process.env.OWNER_WHATSAPP_IDS =
      "573001111111@s.whatsapp.net,573002222222@s.whatsapp.net";
  });

  afterEach(() => {
    process.env.OWNER_WHATSAPP_IDS = ORIGINAL_ENV;
  });

  test("true si el JID está en la lista", () => {
    expect(isOwner("573001111111@s.whatsapp.net")).toBe(true);
  });

  test("reconoce al owner por LID o por teléfono", () => {
    learnIdentity("111111111111111@lid", "573001111111@s.whatsapp.net");
    expect(isOwner("111111111111111@lid")).toBe(true);

    process.env.OWNER_WHATSAPP_IDS = "111111111111111@lid";
    expect(isOwner("573001111111@s.whatsapp.net")).toBe(true);
    expect(isOwner("573002222222@s.whatsapp.net")).toBe(false);
    clearIdentityMap();
  });

  test("false si el JID no está en la lista", () => {
    expect(isOwner("573009999999@s.whatsapp.net")).toBe(false);
  });

  test("false si la variable de entorno no está seteada", () => {
    delete process.env.OWNER_WHATSAPP_IDS;
    expect(isOwner("573001111111@s.whatsapp.net")).toBe(false);
  });
});

describe("isOwner con LID y alias", () => {
  beforeEach(() => {
    clearIdentityMap();
    process.env.OWNER_WHATSAPP_IDS = "100000000000001@lid";
  });

  afterEach(() => {
    clearIdentityMap();
    process.env.OWNER_WHATSAPP_IDS = ORIGINAL_ENV;
  });

  test("ignora el sufijo de dispositivo y mayúsculas", () => {
    expect(isOwner("100000000000001:7@LID")).toBe(true);
  });

  test("el número no es owner hasta verlo junto al LID configurado", () => {
    expect(isOwner("573001111111@s.whatsapp.net")).toBe(false);

    learnIdentity("100000000000001@lid", "573001111111@s.whatsapp.net");

    expect(isOwner("573001111111@s.whatsapp.net")).toBe(true);
  });

  test("no recuerda alias de quien no es owner", () => {
    learnIdentity("100000000000009@lid", "573009999999@s.whatsapp.net");

    expect(isOwner("573009999999@s.whatsapp.net")).toBe(false);
    expect(isOwner("100000000000009@lid")).toBe(false);
  });

  test("string vacío nunca es owner", () => {
    expect(isOwner("")).toBe(false);
  });
});
