import {
  DRUGS,
  formatDrugDuration,
  formatDrugPrice,
} from "./drugs.catalog";
import {
  POTIONS,
  formatPotionHeal,
  formatPotionPrice,
} from "./potions.catalog";
import {
  formatLuxuryPrice,
  getLuxuriesByCategory,
  getLuxuryCategories,
  luxurySellPrice,
  ownsLuxury,
  protectedLuxuryValue,
  type Luxury,
} from "./luxuries.catalog";
import {
  WEAPONS,
  formatWeaponPrice,
  getWeaponsByTier,
  type WeaponTier,
} from "./weapons.catalog";

export function buildShopMenu(): string {
  return [
    "🛒 *Shop*",
    "",
    "🍺 *Bebidas*",
    "• `/shop drink` — ver licores curativos",
    "• `/shop buy drink <1-5>` — comprar licor",
    "• `/drink <1-5>` — usar un licor",
    "",
    "💊 *Drogas*",
    "• `/shop drug` — ver drogas y efectos",
    "• `/shop buy drug <1-4>` — comprar droga",
    "• `/drug <1-4>` — usar una",
    "",
    "⚔️ *Espadas*",
    "• `/shop sword` — ver niveles de espadas",
    "• `/shop sword <1-10>` — listar un nivel",
    "• `/shop buy sword <nivel> <n>` — comprar (orden progresivo, sin saltar)",
    "",
    "💎 *Lujos*",
    "• `/shop luxury` — clases (dinero que no se roba)",
    "• `/shop buy luxury <categoria> <n>` — comprar (uno de cada uno)",
    "• `/shop sell luxury <categoria> <n>` — vender (recuperas el 90%)",
  ].join("\n");
}

export function buildShopLuxuryMenu(
  catalog: readonly Luxury[],
  ownedIds: readonly string[],
): string {
  const categories = getLuxuryCategories(catalog);
  const lines = [
    "💎 *Lujos*",
    "_Dinero seguro: /attack no lo roba. Vender devuelve el 90%._",
    "",
  ];

  if (categories.length === 0) {
    lines.push("Aún no hay lujos a la venta.", "", "• `/shop` — volver al menú");
    return lines.join("\n");
  }

  for (const category of categories) {
    const count = getLuxuriesByCategory(category, catalog).length;
    lines.push(`• \`/shop luxury ${category}\` — *${category}* (${count})`);
  }

  lines.push(
    "",
    `🔒 Valor protegido: *${formatLuxuryPrice(protectedLuxuryValue(ownedIds, catalog))}*`,
    "",
    "• `/shop buy luxury <categoria> <n>` — comprar (uno de cada uno)",
    "• `/shop sell luxury <categoria> <n>` — vender (90%)",
    "• `/shop` — volver al menú",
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
    `💎 *Lujos · ${category}*`,
    "_Uno de cada objeto. Varios de la misma clase sí._",
    "",
  ];

  for (const [index, item] of items.entries()) {
    const owned = ownsLuxury(ownedIds, item.id);
    const linesForItem = [
      `*${index + 1}.* ${item.name}${owned ? " · ✅ tuyo" : ""}`,
      `   💰 *${formatLuxuryPrice(item.price)}* · vender *${formatLuxuryPrice(luxurySellPrice(item.price))}*`,
    ];
    if (item.description) {
      linesForItem.push(`   _${item.description}_`);
    }
    linesForItem.push("");
    lines.push(...linesForItem);
  }

  lines.push(
    `• \`/shop buy luxury ${category} <n>\` — comprar`,
    `• \`/shop sell luxury ${category} <n>\` — vender`,
    "• `/shop luxury` — otras clases",
    "• `/shop` — menú de tienda",
  );
  return lines.join("\n");
}

export function buildShopDrinkMenu(): string {
  const lines = [
    "🍺 *Bebidas / Licores*",
    "_Curán HP. No van a la mano (bolsa aparte)._",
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
    "• `/shop buy drink <1-5>` — comprar",
    "• `/drink <1-5>` — beber / curar",
    "• `/shop` — volver al menú",
  );
  return lines.join("\n");
}

export function buildShopDrugMenu(): string {
  const lines = [
    "💊 *Drogas*",
    "_Buffs con tiempo. No van a la mano (bolsa aparte)._",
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
    "• `/shop buy drug <1-4>` — comprar",
    "• `/drug <1-4>` — usar",
    "• `/shop` — volver al menú",
  );
  return lines.join("\n");
}

function tierPriceRange(tier: WeaponTier): string {
  const weapons = getWeaponsByTier(tier);
  const prices = weapons.map((w) => w.price);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  if (min === max) return formatWeaponPrice(min);
  return `${formatWeaponPrice(min)} – ${formatWeaponPrice(max)}`;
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

export function buildShopSwordTiersMenu(): string {
  const lines = [
    "⚔️ *Espadas*",
    "",
    "Elige un nivel:",
  ];

  for (let tier = 1; tier <= 10; tier++) {
    const t = tier as WeaponTier;
    lines.push(
      `• \`/shop sword ${t}\` — *Nivel ${t}* · ${TIER_TITLES[t]} (${tierPriceRange(t)})`,
    );
  }

  lines.push("", "• `/shop` — volver al menú");
  return lines.join("\n");
}

export function buildShopSwordTierList(tier: WeaponTier): string {
  const weapons = getWeaponsByTier(tier);
  const lines = [
    `⚔️ *Espadas · Nivel ${tier}*`,
    `_${TIER_TITLES[tier]}_`,
    "",
  ];

  for (const [index, weapon] of weapons.entries()) {
    lines.push(
      `*${index + 1}.* ${weapon.name}`,
      `   💰 *${formatWeaponPrice(weapon.price)}*`,
      `   _${weapon.description}_`,
      "",
    );
  }

  lines.push(
    `• \`/shop buy sword ${tier} <n>\` — comprar (n = 1–${weapons.length})`,
    "• `/shop sword` — otros niveles",
    "• `/shop` — menú de tienda",
  );
  return lines.join("\n");
}

/** Sanity helper for tests / future buy flow. */
export function shopWeaponCount(): number {
  return WEAPONS.length;
}
