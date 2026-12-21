import { describe, expect, test } from "bun:test";
import type { proto } from "baileys";
import {
  firstAllowedSocialUrl,
  parseAllowedSocialUrl,
  quotedMessageText,
  socialUrlFromQuotedMessage,
} from "./social-url";

describe("parseAllowedSocialUrl", () => {
  test("acepta Instagram, Facebook, YouTube y TikTok en HTTPS", () => {
    expect(
      parseAllowedSocialUrl("https://www.instagram.com/reel/abc123/")?.hostname,
    ).toBe("www.instagram.com");
    expect(parseAllowedSocialUrl("https://instagr.am/p/xyz/")?.hostname).toBe(
      "instagr.am",
    );
    expect(parseAllowedSocialUrl("https://fb.watch/abcd/")?.hostname).toBe(
      "fb.watch",
    );
    expect(
      parseAllowedSocialUrl("https://m.facebook.com/watch/?v=1")?.hostname,
    ).toBe("m.facebook.com");
    expect(
      parseAllowedSocialUrl("https://www.youtube.com/shorts/abc123/")?.hostname,
    ).toBe("www.youtube.com");
    expect(parseAllowedSocialUrl("https://youtu.be/abc123")?.hostname).toBe(
      "youtu.be",
    );
    expect(
      parseAllowedSocialUrl("https://www.tiktok.com/@x/video/1")?.hostname,
    ).toBe("www.tiktok.com");
    expect(parseAllowedSocialUrl("https://vm.tiktok.com/abcd/")?.hostname).toBe(
      "vm.tiktok.com",
    );
  });

  test("rechaza hosts ajenos, HTTP y credenciales", () => {
    expect(parseAllowedSocialUrl("https://twitter.com/x/status/1")).toBeNull();
    expect(parseAllowedSocialUrl("https://vimeo.com/123")).toBeNull();
    expect(
      parseAllowedSocialUrl("http://www.instagram.com/reel/abc123/"),
    ).toBeNull();
    expect(
      parseAllowedSocialUrl("https://user:pass@instagram.com/p/abc/"),
    ).toBeNull();
    expect(
      parseAllowedSocialUrl("https://instagram.com.evil.test/p/abc/"),
    ).toBeNull();
  });
});

describe("firstAllowedSocialUrl", () => {
  test("toma el primer link permitido aunque haya texto alrededor", () => {
    const url = firstAllowedSocialUrl(
      "miren esto https://www.instagram.com/reel/abc123/ jaja",
    );
    expect(url?.href).toContain("instagram.com/reel/abc123");
  });

  test("ignora un link no permitido y usa el de Facebook si aparece después", () => {
    const url = firstAllowedSocialUrl(
      "https://example.com/x y https://fb.watch/abcd/",
    );
    expect(url?.hostname).toBe("fb.watch");
  });

  test("saca puntuación pegada al final", () => {
    const url = firstAllowedSocialUrl(
      "https://www.instagram.com/p/abc123/).",
    );
    expect(url?.pathname).toBe("/p/abc123/");
  });
});

describe("quotedMessageText / socialUrlFromQuotedMessage", () => {
  test("lee conversation y extendedText", () => {
    expect(quotedMessageText({ conversation: "hola" })).toBe("hola");
    expect(
      quotedMessageText({
        extendedTextMessage: { text: "https://fb.watch/zz/" },
      }),
    ).toBe("https://fb.watch/zz/");
  });

  test("encuentra el link dentro del mensaje citado", () => {
    const url = socialUrlFromQuotedMessage({
      extendedTextMessage: {
        text: "reel https://www.instagram.com/reel/abc123/",
      },
    });
    expect(url?.hostname).toBe("www.instagram.com");
  });

  test("usa canonicalUrl del preview si el texto no trae el link", () => {
    const url = socialUrlFromQuotedMessage({
      extendedTextMessage: {
        text: "Wilfren Rivero on Instagram",
        canonicalUrl: "https://www.instagram.com/reel/abc123/",
      } as proto.Message.IExtendedTextMessage,
    });
    expect(url?.hostname).toBe("www.instagram.com");
  });
});
