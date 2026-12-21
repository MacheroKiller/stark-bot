/** Normalize a bottle prompt for dedupe (lowercase, collapse space). */
export function questionKey(text: string): string {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** True when `text` was already asked in this session. */
export function isDuplicateQuestion(
  text: string,
  recentKeys: readonly string[],
): boolean {
  const key = questionKey(text);
  if (!key) return true;
  return recentKeys.includes(key);
}
