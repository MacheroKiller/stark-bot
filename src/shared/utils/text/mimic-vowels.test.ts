import { describe, expect, test } from "bun:test";
import { mimicVowels } from "./mimic-vowels";

describe("mimicVowels", () => {
  test("hola → hili", () => {
    expect(mimicVowels("hola")).toBe("hili");
  });

  test("preserves consonants and spaces", () => {
    expect(mimicVowels("Buenos dias")).toBe("Biinis diis");
  });

  test("maps accented vowels", () => {
    expect(mimicVowels("café")).toBe("cifi");
    expect(mimicVowels("Árbol")).toBe("Irbil");
  });

  test("empty string", () => {
    expect(mimicVowels("")).toBe("");
  });
});
