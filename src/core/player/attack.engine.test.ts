import { describe, expect, test } from "bun:test";
import {
  computeStealAmount,
  getAttackOdds,
  resolveAttack,
} from "./attack.engine";
import { BODY_PARTS, clampHp, pickBodyPart } from "./body-parts";

describe("attack odds", () => {
  test("tier 10 nunca llega a 100%", () => {
    const odds = getAttackOdds(10);
    expect(odds.hitSuccess).toBeLessThan(1);
    expect(odds.moneySteal).toBeLessThan(1);
    expect(odds.hpDamage).toBeLessThan(1);
  });

  test("tier 1 es mucho peor que tier 10", () => {
    expect(getAttackOdds(1).hitSuccess).toBeLessThan(
      getAttackOdds(10).hitSuccess,
    );
  });
});

describe("computeStealAmount", () => {
  test("0 si la víctima no tiene balance", () => {
    expect(computeStealAmount(0, 0.15)).toBe(0);
  });

  test("mínimo 1 si hay balance positivo", () => {
    expect(computeStealAmount(10, 0.01)).toBe(1);
  });

  test("respeta el porcentaje", () => {
    expect(computeStealAmount(1000, 0.15)).toBe(150);
  });
});

describe("body parts", () => {
  test("daño máximo es 10 (un corazón)", () => {
    expect(Math.max(...BODY_PARTS.map((p) => p.damage))).toBe(10);
  });

  test("daño mínimo es 0.1", () => {
    expect(Math.min(...BODY_PARTS.map((p) => p.damage))).toBe(0.1);
  });

  test("clampHp no baja de 0", () => {
    expect(clampHp(-5)).toBe(0);
  });

  test("pickBodyPart usa el rng", () => {
    const part = pickBodyPart(() => 0, 1);
    expect(part.id).toBeTruthy();
  });
});

describe("resolveAttack", () => {
  test("miss sin arma en defensa no contraataca", () => {
    const outcome = resolveAttack({
      attackerTier: 1,
      victimBalance: 1000,
      defenderTier: null,
      rng: () => 0.99,
    });
    expect(outcome.kind).toBe("miss");
    if (outcome.kind === "miss") {
      expect(outcome.counter).toEqual({
        happened: false,
        reason: "unarmed",
      });
    }
  });

  test("miss con arma basura suele fallar el contraataque", () => {
    // attacker miss (0.99), then counter roll fails for tier 1 (need < 0.08)
    let i = 0;
    const rng = () => {
      const values = [0.99, 0.5];
      return values[i++] ?? 0;
    };
    const outcome = resolveAttack({
      attackerTier: 1,
      victimBalance: 1000,
      defenderTier: 1,
      rng,
    });
    expect(outcome.kind).toBe("miss");
    if (outcome.kind === "miss") {
      expect(outcome.counter).toEqual({
        happened: false,
        reason: "failed",
      });
    }
  });

  test("miss con arma buena puede contraatacar", () => {
    // attacker miss, defender tier 10 counter succeeds (0.1 < 0.9), then body part
    let i = 0;
    const rng = () => {
      const values = [0.99, 0.1, 0];
      return values[i++] ?? 0;
    };
    const outcome = resolveAttack({
      attackerTier: 1,
      victimBalance: 1000,
      defenderTier: 10,
      rng,
    });
    expect(outcome.kind).toBe("miss");
    if (outcome.kind === "miss") {
      expect(outcome.counter.happened).toBe(true);
      if (outcome.counter.happened) {
        expect(outcome.counter.counterDamage).toBeGreaterThan(0);
        expect(outcome.counter.counterPart.name).toBeTruthy();
      }
    }
  });

  test("hit puede robar sin HP", () => {
    let i = 0;
    const rng = () => {
      const values = [0.1, 0.1, 0.9];
      return values[i++] ?? 0;
    };
    const outcome = resolveAttack({
      attackerTier: 10,
      victimBalance: 1000,
      defenderTier: null,
      rng,
    });
    expect(outcome.kind).toBe("hit");
    if (outcome.kind === "hit") {
      expect(outcome.stoleMoney).toBe(true);
      expect(outcome.stealAmount).toBe(150);
      expect(outcome.dealtHp).toBe(false);
      expect(outcome.hitDamage).toBe(0);
    }
  });
});
