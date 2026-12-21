import { describe, expect, mock, test } from "bun:test";
import sharp from "sharp";
import {
  AvatarService,
  isAllowedAvatarUrl,
  type FetchFn,
} from "./avatar.service";

const URL_OK = "https://pps.whatsapp.net/v/t61/abc.jpg?oh=1&oe=2";

async function jpeg(): Promise<Buffer> {
  return sharp({
    create: { width: 64, height: 64, channels: 3, background: "#3366ff" },
  })
    .jpeg()
    .toBuffer();
}

function okFetch(body: Buffer | Uint8Array): FetchFn {
  return mock(
    async () => new Response(body, { status: 200 }),
  ) as unknown as FetchFn;
}

describe("isAllowedAvatarUrl (SSRF guard)", () => {
  test("accepts WhatsApp CDN over HTTPS", () => {
    expect(isAllowedAvatarUrl(URL_OK)).toBe(true);
    expect(isAllowedAvatarUrl("https://mmg.whatsapp.net/x")).toBe(true);
  });

  test("rejects anything else", () => {
    for (const url of [
      "http://pps.whatsapp.net/x",
      "https://evil.com/x",
      "https://whatsapp.net.evil.com/x",
      "https://169.254.169.254/latest/meta-data",
      "https://localhost/x",
      "https://user:pass@pps.whatsapp.net/x",
      "https://pps.whatsapp.net:8443/x",
      "file:///etc/passwd",
      "not a url",
    ]) {
      expect(isAllowedAvatarUrl(url)).toBe(false);
    }
  });
});

describe("AvatarService", () => {
  test("downloads, validates and normalizes the picture", async () => {
    const service = new AvatarService(
      async () => URL_OK,
      okFetch(await jpeg()),
    );
    const avatar = await service.getAvatar("a@s.whatsapp.net");
    const meta = await sharp(avatar!).metadata();
    expect(meta.format).toBe("png");
    expect(meta.width).toBe(meta.height);
  });

  test("no profile picture → undefined, without fetching", async () => {
    const fetchImpl = okFetch(Buffer.alloc(0));
    const service = new AvatarService(async () => undefined, fetchImpl);
    expect(await service.getAvatar("a@s.whatsapp.net")).toBeUndefined();
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  test("private picture (WhatsApp error) → undefined", async () => {
    const service = new AvatarService(async () =>
      Promise.reject(new Error("not-authorized")),
    );
    expect(await service.getAvatar("a@s.whatsapp.net")).toBeUndefined();
  });

  test("non-CDN URL is never fetched", async () => {
    const fetchImpl = okFetch(await jpeg());
    const service = new AvatarService(
      async () => "https://evil.com/a.jpg",
      fetchImpl,
    );
    expect(await service.getAvatar("a@s.whatsapp.net")).toBeUndefined();
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  test("expired URL / HTTP error → undefined", async () => {
    const fetchImpl = mock(
      async () => new Response("gone", { status: 403 }),
    ) as unknown as FetchFn;
    const service = new AvatarService(async () => URL_OK, fetchImpl);
    expect(await service.getAvatar("a@s.whatsapp.net")).toBeUndefined();
  });

  test("bytes that are not an image → undefined", async () => {
    const service = new AvatarService(
      async () => URL_OK,
      okFetch(Buffer.from("<html>")),
    );
    expect(await service.getAvatar("a@s.whatsapp.net")).toBeUndefined();
  });

  test("oversized download is cut off", async () => {
    const big = Buffer.alloc(3 * 1024 * 1024, 1);
    const service = new AvatarService(async () => URL_OK, okFetch(big));
    expect(await service.getAvatar("a@s.whatsapp.net")).toBeUndefined();
  });

  test("redirects are refused and requests time out", async () => {
    const fetchImpl = mock(async (_url: string, init?: RequestInit) => {
      expect(init?.redirect).toBe("error");
      expect(init?.signal).toBeDefined();
      return new Response(await jpeg());
    }) as unknown as FetchFn;
    await new AvatarService(async () => URL_OK, fetchImpl).getAvatar(
      "a@s.whatsapp.net",
    );
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  test("results are cached and concurrent calls share one download", async () => {
    const getUrl = mock(async () => URL_OK);
    const body = await jpeg();
    const fetchImpl = mock(
      async () => new Response(body),
    ) as unknown as FetchFn;
    const service = new AvatarService(getUrl, fetchImpl);
    await Promise.all([
      service.getAvatar("a@x"),
      service.getAvatar("a@x"),
      service.getAvatar("a@x"),
    ]);
    await service.getAvatar("a@x");
    expect(getUrl).toHaveBeenCalledTimes(1);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  test("'no picture' is cached too", async () => {
    const getUrl = mock(async () => undefined);
    const service = new AvatarService(getUrl);
    await service.getAvatar("b@x");
    await service.getAvatar("b@x");
    expect(getUrl).toHaveBeenCalledTimes(1);
  });
});
