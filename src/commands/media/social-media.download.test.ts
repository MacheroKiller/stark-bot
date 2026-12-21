import { describe, expect, test } from "bun:test";
import { writeFile } from "fs/promises";
import { dirname, join } from "path";
import {
  buildYtDlpArgs,
  classifyDownloadedMedia,
  downloadSocialMedia,
  pickDownloadedFilename,
  sniffMediaKind,
  SocialDownloadError,
} from "./social-media.download";

describe("buildYtDlpArgs", () => {
  test("pasa la URL después de -- y limita el tamaño", () => {
    const args = buildYtDlpArgs(
      "https://www.instagram.com/reel/abc/",
      "/tmp/media.%(ext)s",
    );
    expect(args).toContain("--no-playlist");
    expect(args).toContain("--max-filesize");
    expect(args).toContain("40M");
    expect(args).toContain("--merge-output-format");
    expect(args).toContain("mp4");
    expect(args).toContain("--download-sections");
    expect(args).toContain("*0-10");
    expect(args.at(-2)).toBe("--");
    expect(args.at(-1)).toBe("https://www.instagram.com/reel/abc/");
  });

  test("agrega flags de cookies antes de --", () => {
    const args = buildYtDlpArgs(
      "https://fb.watch/abcd/",
      "/tmp/media.%(ext)s",
      ["--cookies-from-browser", "edge"],
    );
    expect(args).toContain("--cookies-from-browser");
    expect(args.indexOf("--cookies-from-browser")).toBeLessThan(
      args.indexOf("--"),
    );
  });
});

describe("pickDownloadedFilename", () => {
  test("prefiere el video y ignora archivos laterales", () => {
    expect(
      pickDownloadedFilename([
        "media.description",
        "media.jpg",
        "media.mp4",
        "media.mp4.part",
      ]),
    ).toBe("media.mp4");
  });

  test("usa la imagen si no hay video", () => {
    expect(pickDownloadedFilename(["media.webp", "media.json"])).toBe(
      "media.webp",
    );
  });
});

describe("classifyDownloadedMedia / sniffMediaKind", () => {
  test("clasifica por extensión", () => {
    expect(classifyDownloadedMedia("media.jpg", Buffer.from("x"))).toBe(
      "image",
    );
    expect(classifyDownloadedMedia("media.mp4", Buffer.from("x"))).toBe(
      "video",
    );
    expect(classifyDownloadedMedia("media.json", Buffer.from("x"))).toBeNull();
  });

  test("clasifica por magic bytes si no hay extensión útil", () => {
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0x00]);
    expect(sniffMediaKind(jpeg)).toBe("image");
    expect(classifyDownloadedMedia("media", jpeg)).toBe("image");

    const mp4 = Buffer.alloc(12);
    mp4.write("ftyp", 4, "latin1");
    expect(sniffMediaKind(mp4)).toBe("video");
  });
});

describe("downloadSocialMedia", () => {
  test("lee el archivo que deja yt-dlp", async () => {
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xdb, 0x00]);
    const media = await downloadSocialMedia(
      "https://www.instagram.com/p/abc/",
      {
        resolveBinary: () => "yt-dlp",
        runYtDlp: async (_binary, args) => {
          const outFlag = args.indexOf("-o");
          const template = args[outFlag + 1]!;
          await writeFile(join(dirname(template), "media.jpg"), jpeg);
          return { code: 0, stderr: "" };
        },
      },
    );
    expect(media.kind).toBe("image");
    expect(media.buffer.equals(jpeg)).toBe(true);
  });

  test("falla si yt-dlp sale con error", async () => {
    await expect(
      downloadSocialMedia("https://fb.watch/abcd/", {
        resolveBinary: () => "yt-dlp",
        runYtDlp: async () => ({ code: 1, stderr: "login required" }),
      }),
    ).rejects.toBeInstanceOf(SocialDownloadError);
  });
});
