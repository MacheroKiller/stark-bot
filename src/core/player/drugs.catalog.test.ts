import { describe, expect, test } from "bun:test";
import {
  DRUGS,
  DRUG_BUFF_DURATION_MS,
  getDrugById,
  getDrugByIndex,
} from "./drugs.catalog";

describe("drugs catalog", () => {
  test("tiene exactamente 3 drogas", () => {
    expect(DRUGS).toHaveLength(3);
  });

  test("efectos distintos por droga", () => {
    expect(getDrugById("perico")?.effect).toBe("gain_x2");
    expect(getDrugById("tusi")?.effect).toBe("untouchable");
    expect(getDrugById("popper")?.effect).toBe("attack_x5");
  });

  test("son caras (mínimo 200k)", () => {
    expect(Math.min(...DRUGS.map((d) => d.price))).toBeGreaterThanOrEqual(
      200_000,
    );
  });

  test("buff dura 2 minutos", () => {
    expect(DRUG_BUFF_DURATION_MS).toBe(120_000);
  });

  test("getDrugByIndex es 1-based", () => {
    expect(getDrugByIndex(1)?.id).toBe("perico");
    expect(getDrugByIndex(0)).toBeUndefined();
    expect(getDrugByIndex(4)).toBeUndefined();
  });
});
