import { describe, expect, test } from "bun:test";
import {
  computeStealAmount,
  getAttackOdds,
  getAttackOddsForIndex,
  resolveAttack,
} from "./attack.engine";
import { BODY_PARTS, clampHp, pickBodyPart } from "./body-parts";

describe("attack odds", () => {
  test("el arma 1 acierta 35% y el arma 100 acierta 80%", () => {
    expect(getAttackOddsForIndex(0).hitSuccess).toBeCloseTo(0.35);
    expect(getAttackOddsForIndex(99).hitSuccess).toBeCloseTo(0.8);
  });

  test("tier 10 nunca llega a 100%", () => {
    const odds = getAttackOdds(10);
    expect(odds.hitSuccess).toBeLessThan(1);
    expect(odds.moneySteal).toBeLessThan(1);
  });

  test("tier 1 es peor que tier 10", () => {
    expect(getAttackOdds(1).hitSuccess).toBeLessThan(
      getAttackOdds(10).hitSuccess,
    );
  });

  test("cada arma siguiente acierta un poco más", () => {
    expect(getAttackOddsForIndex(1).hitSuccess).toBeGreaterThan(
      getAttackOddsForIndex(0).hitSuccess,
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
  test("daño base máximo es 10 (un corazón)", () => {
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

describe("damage scaling", () => {
  function sequence(...values: number[]) {
    let i = 0;
    return () => values[i++] ?? 0;
  }

  function hit(attackerIndex: number, partRoll: number) {
    const outcome = resolveAttack({
      attackerTier: 10,
      attackerIndex,
      victimBalance: 0,
      defenderTier: null,
      rng: sequence(0, 0.99, partRoll),
    });
    if (outcome.kind !== "hit") throw new Error("expected a hit");
    return outcome;
  }

  test("cada arma siguiente pega más", () => {
    expect(getAttackOddsForIndex(0).damageMultiplier).toBe(1);
    expect(getAttackOddsForIndex(99).damageMultiplier).toBe(10);
    for (let i = 1; i < 100; i++) {
      expect(getAttackOddsForIndex(i).damageMultiplier).toBeGreaterThan(
        getAttackOddsForIndex(i - 1).damageMultiplier,
      );
    }
  });

  test("la última arma hace one shot solo al corazón", () => {
    const seen = new Set<string>();
    for (let step = 0; step < 1000; step++) {
      const outcome = hit(99, step / 1000);
      const part = outcome.hitPart!.id;
      seen.add(part);
      if (part === "heart") expect(outcome.hitDamage).toBe(100);
      else expect(outcome.hitDamage).toBeLessThan(100);
    }
    expect(seen.size).toBe(BODY_PARTS.length);
  });

  test("la penúltima arma no llega a 100", () => {
    const outcome = hit(98, 0);
    expect(outcome.hitPart?.id).toBe("heart");
    expect(outcome.hitDamage).toBe(97.7);
  });

  test("el contraataque usa la escala del defensor", () => {
    const outcome = resolveAttack({
      attackerTier: 1,
      attackerIndex: 0,
      victimBalance: 0,
      defenderTier: 10,
      defenderIndex: 99,
      rng: sequence(0.99, 0, 0),
    });
    if (outcome.kind !== "miss" || !outcome.counter.happened) {
      throw new Error("expected a counterattack");
    }
    expect(outcome.counter.counterDamage).toBe(100);
  });
});

describe("resolveAttack", () => {
  test("miss sin arma en defensa no contraataca", () => {
    const outcome = resolveAttack({
      attackerTier: 1,
      attackerIndex: 0,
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
    let i = 0;
    const rng = () => {
      const values = [0.99, 0.5];
      return values[i++] ?? 0;
    };
    const outcome = resolveAttack({
      attackerTier: 1,
      attackerIndex: 0,
      victimBalance: 1000,
      defenderTier: 1,
      defenderIndex: 0,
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

  test("miss con arma buena puede contraatacar a la mitad de su acierto", () => {
    let i = 0;
    const rng = () => {
      const values = [0.99, 0.1, 0];
      return values[i++] ?? 0;
    };
    const outcome = resolveAttack({
      attackerTier: 1,
      attackerIndex: 0,
      victimBalance: 1000,
      defenderTier: 10,
      defenderIndex: 99,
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

  test("al acertar siempre quita vida", () => {
    let i = 0;
    const rng = () => {
      const values = [0.1, 0.99, 0];
      return values[i++] ?? 0;
    };
    const outcome = resolveAttack({
      attackerTier: 10,
      attackerIndex: 99,
      victimBalance: 1000,
      defenderTier: null,
      rng,
    });
    expect(outcome.kind).toBe("hit");
    if (outcome.kind === "hit") {
      expect(outcome.stoleMoney).toBe(false);
      expect(outcome.dealtHp).toBe(true);
      expect(outcome.hitDamage).toBeGreaterThan(0);
      expect(outcome.hitPart).not.toBeNull();
    }
  });

  test("hit puede robar y además quitar vida", () => {
    let i = 0;
    const rng = () => {
      const values = [0.1, 0.1, 0];
      return values[i++] ?? 0;
    };
    const outcome = resolveAttack({
      attackerTier: 10,
      attackerIndex: 99,
      victimBalance: 1000,
      defenderTier: null,
      rng,
    });
    expect(outcome.kind).toBe("hit");
    if (outcome.kind === "hit") {
      expect(outcome.stoleMoney).toBe(true);
      expect(outcome.stealAmount).toBe(120);
      expect(outcome.dealtHp).toBe(true);
      expect(outcome.hitDamage).toBeGreaterThan(0);
    }
  });

  test("Popper suma 25 puntos y no pasa de 95%", () => {
    const outcome = resolveAttack({
      attackerTier: 10,
      attackerIndex: 99,
      victimBalance: 1000,
      defenderTier: null,
      hitSuccessBonus: 0.25,
      hitSuccessCap: 0.95,
      rng: () => 0.94,
    });
    expect(outcome.kind).toBe("hit");

    const capped = resolveAttack({
      attackerTier: 10,
      attackerIndex: 99,
      victimBalance: 1000,
      defenderTier: null,
      hitSuccessBonus: 0.25,
      hitSuccessCap: 0.95,
      rng: () => 0.96,
    });
    expect(capped.kind).toBe("miss");
  });
});
