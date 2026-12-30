import { DRUGS, formatDrugDuration, formatDrugPrice } from "./drugs.catalog";
import {
  POTIONS,
  formatPotionHeal,
  formatPotionPrice,
} from "./potions.catalog";
import {
  LUXURY_SELL_RATE,
  formatLuxuryPrice,
  getLuxuriesByCategory,
  getLuxuryCategories,
  ownsLuxury,
  protectedLuxuryValue,
  type Luxury,
} from "./luxuries.catalog";
import {
  WEAPONS,
  formatWeaponPrice,
  getHighestUnlockedTier,
  getWeaponsByTier,
  ownsWeapon,
  type Weapon,
  type WeaponTier,
} from "./weapons.catalog";

const MAX_WEAPON_TIER: WeaponTier = 10;
import {
  ANVIL_PRICE,
  FISHING_RODS,
  formatAnvilPrice,
  formatLootSellPrice,
  formatRodPrice,
  getLootById,
} from "../games/fishing";
import {
  joinMenu,
  menuCommand,
  menuFooter,
  menuHeading,
  menuTitle,
} from "../menus/menu-format";

export function buildShopMenu(casinoEnabled: boolean): string {
  return joinMenu([
    menuTitle("Tienda"),
    [
      menuHeading("Categorías"),
      menuCommand("/shop drink", "licores curativos"),
      ...(casinoEnabled ? [menuCommand("/shop drug", "drogas y efectos")] : []),
      menuCommand("/shop sword", "niveles de espadas"),
      menuCommand("/shop luxury", "lujos que no se roban"),
      menuCommand("/shop fish", "pesca: cañas, yunque y venta"),
    ],
    menuFooter(
      "Abre una categoría para ver precios, compra y venta.",
      "Volver: `/help shop`",
    ),
  ]);
}

export function buildShopFishMenu(
  fishStacks: readonly { id: string; qty: number }[] = [],
): string {
  const lines = [
    menuTitle("Pesca"),
    "_Cañas, yunque y venta del botín. Pescar: `/fish`._",
    "",
    menuHeading("Cañas"),
  ];

  for (const [index, rod] of FISHING_RODS.entries()) {
    lines.push(
      `*${index + 1}.* ${rod.name} · *${formatRodPrice(rod.price)}* · _${rod.description}_`,
    );
  }
  lines.push("");

  lines.push(
    menuHeading("Yunque"),
    `💰 *${formatAnvilPrice(ANVIL_PRICE)}* · una vez · luego \`/anvil\` (con libro)`,
    "_Los libros salen pescando (tesoro) o combinando dos iguales en `/anvil`._",
    "",
    menuCommand("/shop buy fish rod <1-6>", "comprar y equipar caña"),
    menuCommand("/shop buy fish anvil", "comprar yunque"),
    menuCommand("/shop sell fish <n>", "vender un stack del botín"),
    menuCommand("/shop sell fish all", "vender todo el botín"),
    "",
  );

  if (fishStacks.length === 0) {
    lines.push("_Botín vacío. Usa `/fish` para pescar._");
  } else {
    lines.push(menuHeading("Tu botín"));
    for (const [index, stack] of fishStacks.entries()) {
      const loot = getLootById(stack.id);
      const name = loot?.name ?? stack.id;
      const unit = loot?.sellPrice ?? 0;
      lines.push(
        `*${index + 1}.* ${name} ×${stack.qty} · 💰 *${formatLootSellPrice(unit * stack.qty)}*`,
      );
    }
  }

  lines.push("", "Volver: `/shop`");
  return lines.join("\n");
}

export function buildShopLuxuryMenu(
  catalog: readonly Luxury[],
  ownedIds: readonly string[],
): string {
  const categories = getLuxuryCategories(catalog);
  const lines = [
    menuTitle("Lujos"),
    "_Dinero seguro: /attack no lo roba. Vender devuelve el 90%._",
    "",
  ];

  if (categories.length === 0) {
    lines.push("Aún no hay lujos a la venta.", "", "Volver: `/shop`");
    return lines.join("\n");
  }

  lines.push(menuHeading("Clases"));
  for (const category of categories) {
    const count = getLuxuriesByCategory(category, catalog).length;
    lines.push(
      menuCommand(`/shop luxury ${category}`, `*${category}* (${count})`),
    );
  }

  lines.push(
    "",
    `Valor protegido: *${formatLuxuryPrice(protectedLuxuryValue(ownedIds, catalog))}*`,
    "",
    menuCommand("/shop buy luxury <category> <n>", "comprar uno de cada uno"),
    menuCommand(
      "/shop sell luxury <category> <n>",
      "vender y recuperar el 90%",
    ),
    "Volver: `/shop`",
  );
  return lines.join("\n");
}

export function buildShopLuxuryCategoryMenu(
  category: string,
  catalog: readonly Luxury[],
  ownedIds: readonly string[],
): string {
  const items = getLuxuriesByCategory(category, catalog);
  const lines = [
    menuTitle(`Lujos · ${category}`),
    `_Uno de cada objeto. Varios de la misma clase sí. Al vender recuperás el ${Math.round(LUXURY_SELL_RATE * 100)} %._`,
    "",
  ];

  for (const [index, item] of items.entries()) {
    const owned = ownsLuxury(ownedIds, item.id);
    lines.push(
      `*${index + 1}.* ${item.name} · *${formatLuxuryPrice(item.price)}*${owned ? " ✅" : ""}`,
    );
  }
  lines.push("");

  lines.push(
    menuCommand(`/shop buy luxury ${category} <n>`, "comprar"),
    menuCommand(`/shop sell luxury ${category} <n>`, "vender"),
    "Otras clases: `/shop luxury`",
    "Volver: `/shop`",
  );
  return lines.join("\n");
}

export function buildShopDrinkMenu(): string {
  const lines = [
    menuTitle("Bebidas"),
    "_Curan HP. Van a la bolsa, no a la mano._",
    "",
  ];

  for (const [index, potion] of POTIONS.entries()) {
    lines.push(
      `*${index + 1}.* ${potion.name}`,
      `   ❤️ +${formatPotionHeal(potion.heal)} · 💰 *${formatPotionPrice(potion.price)}*`,
      `   _${potion.description}_`,
      "",
    );
  }

  lines.push(
    menuCommand("/shop buy drink <1-5>", "comprar"),
    menuCommand("/drink <1-5>", "beber y curar"),
    "Volver: `/shop`",
  );
  return lines.join("\n");
}

export function buildShopDrugMenu(): string {
  const lines = [
    menuTitle("Drogas"),
    "_Buffs con tiempo. Van a la bolsa, no a la mano._",
    "",
  ];

  for (const [index, drug] of DRUGS.entries()) {
    lines.push(
      `*${index + 1}.* ${drug.name}`,
      `   💰 *${formatDrugPrice(drug.price)}* · ⏱ *${formatDrugDuration(drug.durationMs)}*`,
      `   _${drug.description}_`,
      "",
    );
  }

  lines.push(
    menuCommand("/shop buy drug <1-4>", "comprar"),
    menuCommand("/drug <1-4>", "usar"),
    "Volver: `/shop`",
  );
  return lines.join("\n");
}

const TIER_TITLES: Record<WeaponTier, string> = {
  1: "Basura absoluta (broma)",
  2: "Absurdas pero molestas",
  3: "Herramientas icónicas",
  4: "Clásicos de acción",
  5: "Armamento pesado / mágico",
  6: "Espadas icónicas de ficción",
  7: "Legendarias de videojuegos",
  8: "Míticas y malditas",
  9: "Poder cósmico / divino",
  10: "Cúspide absoluta",
};

/** The most expensive weapon of the last tier: nothing beats it. */
export function bestWeapon(): Weapon {
  const top = getWeaponsByTier(MAX_WEAPON_TIER);
  return top.reduce((best, w) => (w.price > best.price ? w : best), top[0]!);
}

/**
 * `/shop sword`: only the tier the player can buy next (one line per
 * weapon), how to unlock the one after, or a closing line once they own
 * the best sword.
 */
export function buildShopSwordMenu(ownedWeaponIds: readonly string[]): string {
  const best = bestWeapon();
  if (ownsWeapon(ownedWeaponIds, best.id)) {
    return joinMenu([
      menuTitle("Espadas"),
      `🏆 Tenés la mejor espada del juego: *${best.name}*.`,
      menuFooter("Volver: `/shop`"),
    ]);
  }

  const tier = getHighestUnlockedTier(ownedWeaponIds);
  const next =
    tier < MAX_WEAPON_TIER
      ? `🔓 Comprá una espada de nivel ${tier} para desbloquear el nivel ${tier + 1}.`
      : `⭐ Último nivel. La mejor espada es *${best.name}*.`;
  return swordTierMenu(tier, ownedWeaponIds, [
    next,
    ...(tier > 1 ? [`Niveles anteriores: ${previousTiers(tier)}`] : []),
  ]);
}

/**
 * `/shop sword <tier>`: an unlocked tier, or how to unlock it. Locked tiers
 * are not listed.
 */
export function buildShopSwordTierList(
  tier: WeaponTier,
  ownedWeaponIds: readonly string[],
): string {
  const unlocked = getHighestUnlockedTier(ownedWeaponIds);
  if (tier > unlocked) {
    return [
      `🔒 El nivel ${tier} está bloqueado.`,
      `Comprá una espada de nivel ${unlocked} para desbloquear el nivel ${unlocked + 1}.`,
      "Tu nivel: `/shop sword`",
    ].join("\n");
  }
  return swordTierMenu(tier, ownedWeaponIds, ["Tu nivel: `/shop sword`"]);
}

function previousTiers(tier: WeaponTier): string {
  return tier === 2 ? "`/shop sword 1`" : `\`/shop sword <1-${tier - 1}>\``;
}

function swordTierMenu(
  tier: WeaponTier,
  ownedWeaponIds: readonly string[],
  notes: string[],
): string {
  const weapons = getWeaponsByTier(tier);
  return joinMenu([
    menuTitle(`Espadas · Nivel ${tier}`),
    `_${TIER_TITLES[tier]}_`,
    weapons.map(
      (weapon, index) =>
        `*${index + 1}.* ${weapon.name} · *${formatWeaponPrice(weapon.price)}*` +
        (ownsWeapon(ownedWeaponIds, weapon.id) ? " ✅" : ""),
    ),
    [
      menuCommand(
        `/shop buy sword ${tier} <n>`,
        `comprar (n = 1–${weapons.length})`,
      ),
      ...notes,
    ],
    menuFooter("Volver: `/shop`"),
  ]);
}

/** Sanity helper for tests / future buy flow. */
export function shopWeaponCount(): number {
  return WEAPONS.length;
}
