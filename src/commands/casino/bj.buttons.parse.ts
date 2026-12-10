export const BJ_HIT_BUTTON = "bj:hit";
export const BJ_STAND_BUTTON = "bj:stand";

export function parseBjButtonId(
  id: string | undefined,
): "hit" | "stand" | null {
  if (id === BJ_HIT_BUTTON) return "hit";
  if (id === BJ_STAND_BUTTON) return "stand";
  return null;
}
