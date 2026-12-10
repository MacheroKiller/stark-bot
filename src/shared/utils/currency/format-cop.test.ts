import { describe, expect, test } from "bun:test";
import { formatCopCurrency } from "./format-cop";

describe("formatCopCurrency", () => {
  test("usa pesos colombianos con separador de miles", () => {
    expect(formatCopCurrency(0)).toBe("$ 0");
    expect(formatCopCurrency(700)).toBe("$ 700");
    expect(formatCopCurrency(1000)).toBe("$ 1.000");
    expect(formatCopCurrency(1_500_000)).toBe("$ 1.500.000");
  });

  test("conserva el signo en montos negativos", () => {
    expect(formatCopCurrency(-100)).toBe("-$ 100");
  });
});
