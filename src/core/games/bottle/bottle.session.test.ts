import { beforeEach, describe, expect, test } from "bun:test";
import {
  addBottleParticipants,
  clearAllBottleSessions,
  getBottleSession,
  isBottleParticipant,
  rememberBottleQuestion,
  removeBottleParticipants,
  setBottleLastPair,
  startBottleSession,
  stopBottleSession,
} from "./bottle.session";
import { questionKey } from "./bottle.dedupe";

const GROUP = "120363000000000099@g.us";
const A = "573000000001@s.whatsapp.net";
const B = "573000000002@s.whatsapp.net";
const C = "573000000003@s.whatsapp.net";

describe("bottle session", () => {
  beforeEach(() => {
    clearAllBottleSessions();
  });

  test("start stores unique participants in order", () => {
    const s = startBottleSession(GROUP, [A, B, A, C]);
    expect(s.participantJids).toEqual([A, B, C]);
    expect(getBottleSession(GROUP)).toBe(s);
  });

  test("start replaces an existing session", () => {
    startBottleSession(GROUP, [A, B]);
    rememberBottleQuestion(getBottleSession(GROUP)!, "old question");
    const next = startBottleSession(GROUP, [B, C]);
    expect(next.participantJids).toEqual([B, C]);
    expect(next.recentQuestionKeys).toEqual([]);
  });

  test("stop clears the session", () => {
    startBottleSession(GROUP, [A, B]);
    expect(stopBottleSession(GROUP)).toBe(true);
    expect(getBottleSession(GROUP)).toBeNull();
    expect(stopBottleSession(GROUP)).toBe(false);
  });

  test("isBottleParticipant", () => {
    const s = startBottleSession(GROUP, [A, B]);
    expect(isBottleParticipant(s, A)).toBe(true);
    expect(isBottleParticipant(s, C)).toBe(false);
  });

  test("rememberBottleQuestion stores normalized keys once", () => {
    const s = startBottleSession(GROUP, [A, B]);
    rememberBottleQuestion(s, "  Hola  Mundo ");
    rememberBottleQuestion(s, "hola mundo");
    expect(s.recentQuestionKeys).toEqual([questionKey("Hola Mundo")]);
  });

  test("setBottleLastPair stores the pair for next", () => {
    const s = startBottleSession(GROUP, [A, B, C]);
    expect(s.lastPair).toBeNull();
    setBottleLastPair(s, [A, C]);
    expect(s.lastPair).toEqual([A, C]);
  });

  test("addBottleParticipants skips duplicates", () => {
    const s = startBottleSession(GROUP, [A, B]);
    const r = addBottleParticipants(s, [B, C, C]);
    expect(r.added).toEqual([C]);
    expect(r.already).toEqual([B]);
    expect(s.participantJids).toEqual([A, B, C]);
  });

  test("removeBottleParticipants clears lastPair if needed", () => {
    const s = startBottleSession(GROUP, [A, B, C]);
    setBottleLastPair(s, [A, B]);
    const r = removeBottleParticipants(s, [B]);
    expect(r.removed).toEqual([B]);
    expect(s.participantJids).toEqual([A, C]);
    expect(s.lastPair).toBeNull();
  });
});
