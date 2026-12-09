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
    "• `/shop buy drug <1-3>` — comprar droga",
    "• `/drug <1-3>` — usar (efecto 2 min)",
    "",
    "⚔️ *Espadas*",
    "• `/shop sword` — ver niveles de espadas",
    "• `/shop sword <1-10>` — listar un nivel",
    "• `/shop buy sword <nivel> <n>` — comprar (orden progresivo, sin saltar)",
  ].join("\n");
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
    `_Efectos duran ${formatDrugDuration()}. Bolsa aparte de la mano._`,
    "",
  ];

  for (const [index, drug] of DRUGS.entries()) {
    lines.push(
      `*${index + 1}.* ${drug.name}`,
      `   💰 *${formatDrugPrice(drug.price)}*`,
      `   _${drug.description}_`,
      "",
    );
  }

  lines.push(
    "• `/shop buy drug <1-3>` — comprar",
    "• `/drug <1-3>` — usar",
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
