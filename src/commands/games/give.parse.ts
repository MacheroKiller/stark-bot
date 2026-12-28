import type { EnchantKind, EnchantLevel } from "../../core/games/fishing";

export const GIVE_USAGE = [
  "*Give*",
  "",
  "`/give @user xp <n>` — dar XP de pesca",
  "`/give @user fish <n> [qty]` — dar un ítem del catálogo",
  "`/give @user book luck|lure <1-3> [qty]` — dar libros",
  "`/give @user rod <1-6> [luck 0-3] [lure 0-3]` — dar una caña, también encantada",
  "`/give @user anvil` — dar el yunque",
  "`/give me …` — dartelo a vos",
].join("\n");

export type GiveTarget = "me" | "mention";

export type GiveAction =
  | { kind: "xp"; amount: number }
  | { kind: "fish"; index: number; qty: number }
  | { kind: "book"; enchant: EnchantKind; level: 1 | 2 | 3; qty: number }
  | {
      kind: "rod";
      tier: number;
      luck: EnchantLevel;
      lure: EnchantLevel;
    }
  | { kind: "anvil" };

export type GiveParseResult =
  { ok: true; target: GiveTarget; action: GiveAction } | { ok: false };

const KIND_ALIASES: Record<string, EnchantKind> = {
  luck: "luck",
  luckofthesea: "luck",
  lots: "luck",
  lure: "lure",
};

function positiveInt(raw: string | undefined): number | null {
  if (!raw || !/^\d+$/.test(raw)) return null;
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < 1) return null;
  return value;
}

function enchantLevel(
  raw: string | undefined,
  allowZero: boolean,
): EnchantLevel | null {
  if (raw == null || !/^\d+$/.test(raw)) return null;
  const value = Number(raw);
  if (value === 0) return allowZero ? 0 : null;
  if (value === 1 || value === 2 || value === 3) return value;
  return null;
}

function parseQty(raw: string | undefined): number | null {
  if (raw == null) return 1;
  return positiveInt(raw);
}

function parseRodEnchants(
  tokens: string[],
): { luck: EnchantLevel; lure: EnchantLevel } | null {
  let luck: EnchantLevel = 0;
  let lure: EnchantLevel = 0;
  const seen = new Set<EnchantKind>();

  for (let i = 0; i < tokens.length; i += 2) {
    const kind = KIND_ALIASES[tokens[i] ?? ""];
    const level = enchantLevel(tokens[i + 1], true);
    if (!kind || level == null || seen.has(kind)) return null;
    seen.add(kind);
    if (kind === "luck") luck = level;
    else lure = level;
  }

  return { luck, lure };
}

/** Parses `/give` after the command word. Target `mention` still needs a WhatsApp mention. */
export function parseGiveCommand(message: string): GiveParseResult {
  const tokens = message
    .trim()
    .split(/\s+/)
    .slice(1)
    .map((token) => token.toLowerCase());

  const targetToken = tokens[0];
  if (!targetToken) return { ok: false };

  const target: GiveTarget | null =
    targetToken === "me"
      ? "me"
      : targetToken.startsWith("@")
        ? "mention"
        : null;
  if (!target) return { ok: false };

  const rest = tokens.slice(1);
  const kind = rest[0];

  if (kind === "xp") {
    const amount = positiveInt(rest[1]);
    if (amount == null || rest.length !== 2) return { ok: false };
    return { ok: true, target, action: { kind: "xp", amount } };
  }

  if (kind === "fish") {
    const index = positiveInt(rest[1]);
    const qty = parseQty(rest[2]);
    if (index == null || qty == null || rest.length > 3) return { ok: false };
    return { ok: true, target, action: { kind: "fish", index, qty } };
  }

  if (kind === "book") {
    const enchant = KIND_ALIASES[rest[1] ?? ""];
    const level = enchantLevel(rest[2], false);
    const qty = parseQty(rest[3]);
    if (
      !enchant ||
      level == null ||
      level === 0 ||
      qty == null ||
      rest.length > 4
    ) {
      return { ok: false };
    }
    return {
      ok: true,
      target,
      action: { kind: "book", enchant, level, qty },
    };
  }

  if (kind === "rod") {
    const tier = positiveInt(rest[1]);
    if (tier == null || tier > 6) return { ok: false };
    const enchants = parseRodEnchants(rest.slice(2));
    if (!enchants) return { ok: false };
    return {
      ok: true,
      target,
      action: { kind: "rod", tier, luck: enchants.luck, lure: enchants.lure },
    };
  }

  if (kind === "anvil" && rest.length === 1) {
    return { ok: true, target, action: { kind: "anvil" } };
  }

  return { ok: false };
}
