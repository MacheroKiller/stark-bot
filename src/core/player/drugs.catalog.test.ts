import { describe, expect, test } from "bun:test";
import {
  DRUGS,
  DRUG_BUFF_DURATION_MS,
  HAPPY_BROWNIE_STAKE_SAVE_CHANCE,
  getDrugById,
  getDrugByIndex,
} from "./drugs.catalog";

describe("drugs catalog", () => {
  test("tiene 4 drogas", () => {
    expect(DRUGS).toHaveLength(4);
  });

  test("efectos distintos por droga", () => {
    expect(getDrugById("perico")?.effect).toBe("gain_x2");
    expect(getDrugById("tusi")?.effect).toBe("untouchable");
    expect(getDrugById("popper")?.effect).toBe("attack_x5");
    expect(getDrugById("happy-brownies")?.effect).toBe("keep_stake");
  });

  test("precios accesibles y Happy Brownies recupera el 15%", () => {
    expect(getDrugById("perico")?.price).toBe(5_000);
    expect(getDrugById("tusi")?.price).toBe(4_000);
    expect(getDrugById("popper")?.price).toBe(3_000);
    expect(getDrugById("happy-brownies")?.price).toBe(500);
    expect(getDrugById("happy-brownies")?.durationMs).toBe(60_000);
    expect(HAPPY_BROWNIE_STAKE_SAVE_CHANCE).toBe(0.15);
  });

  test("buff caro dura 2 minutos", () => {
    expect(DRUG_BUFF_DURATION_MS).toBe(120_000);
    expect(getDrugById("perico")?.durationMs).toBe(120_000);
  });

  test("getDrugByIndex es 1-based", () => {
    expect(getDrugByIndex(1)?.id).toBe("perico");
    expect(getDrugByIndex(4)?.id).toBe("happy-brownies");
    expect(getDrugByIndex(0)).toBeUndefined();
    expect(getDrugByIndex(5)).toBeUndefined();
  });
});
