/** Shared WhatsApp menu formatting: title, spaced sections, short command lines. */

export function menuTitle(title: string): string {
  return `*${title}*`;
}

export function menuHeading(heading: string): string {
  return `*${heading}*`;
}

export function menuCommand(
  command: string,
  description: string,
  status = "",
): string {
  return `\`${command}\` — ${description}${status}`;
}

export function menuFooter(...hints: string[]): string[] {
  return hints.filter(Boolean);
}

/** Join blocks with a blank line between them. Empty blocks are skipped. */
export function joinMenu(
  blocks: Array<string | readonly string[] | null | undefined | false>,
): string {
  const parts: string[] = [];

  for (const block of blocks) {
    if (!block) continue;
    const lines = typeof block === "string" ? [block] : [...block];
    if (lines.length === 0) continue;
    if (parts.length > 0) parts.push("");
    parts.push(...lines);
  }

  return parts.join("\n");
}
