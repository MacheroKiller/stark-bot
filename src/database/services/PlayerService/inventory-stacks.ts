export type StackItem = { id: string; qty: number };

/** Adds qty to a stack by id (creates the stack if missing). */
export function addToStacks(
  stacks: readonly StackItem[],
  id: string,
  qty: number,
): StackItem[] {
  const next = stacks.map((stack) => ({ ...stack }));
  const existing = next.find((stack) => stack.id === id);
  if (existing) {
    existing.qty += qty;
  } else {
    next.push({ id, qty });
  }
  return next;
}

/**
 * Removes qty from a stack by id.
 * @returns Updated stacks, or `null` if the stack is missing or too small.
 */
export function removeFromStacks(
  stacks: readonly StackItem[],
  id: string,
  qty: number,
): StackItem[] | null {
  const idx = stacks.findIndex((stack) => stack.id === id);
  if (idx < 0 || stacks[idx]!.qty < qty) return null;

  const nextQty = stacks[idx]!.qty - qty;
  if (nextQty <= 0) {
    return stacks.filter((_, i) => i !== idx).map((stack) => ({ ...stack }));
  }

  return stacks.map((stack, i) =>
    i === idx ? { ...stack, qty: nextQty } : { ...stack },
  );
}

/** Joins two bags; quantities of the same id add up. */
export function mergeStacks(
  a: readonly StackItem[] | undefined,
  b: readonly StackItem[] | undefined,
): StackItem[] {
  let out = [...(a ?? [])].map((stack) => ({ ...stack }));
  for (const stack of b ?? []) out = addToStacks(out, stack.id, stack.qty);
  return out;
}

/** Keeps only well-formed stacks (string id, positive integer qty). */
export function validStacks(value: unknown): StackItem[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (stack): stack is StackItem =>
      typeof stack?.id === "string" &&
      Number.isInteger(stack?.qty) &&
      stack.qty > 0,
  );
}
