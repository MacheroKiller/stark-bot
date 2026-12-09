export type DieValue = 1 | 2 | 3 | 4 | 5 | 6;

const DIE_MIN = 1;
const DIE_MAX = 6;

/** Rolls a single die (1–6). */
export function rollDie(): DieValue {
  return (Math.floor(Math.random() * DIE_MAX) + DIE_MIN) as DieValue;
}

/** Rolls the three Sic Bo dice. */
export function rollSicBoDice(): [DieValue, DieValue, DieValue] {
  return [rollDie(), rollDie(), rollDie()];
}

export function sumDice(dice: readonly [DieValue, DieValue, DieValue]): number {
  return dice[0] + dice[1] + dice[2];
}
