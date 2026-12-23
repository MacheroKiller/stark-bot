/**
 * Unique luxuries. Wallet cash can be stolen on /attack; these cannot.
 * Selling returns 90% of the purchase price (back into the wallet).
 * Each id can be owned once. Several items may share a category
 * (many bikes, only one R1).
 * `category` is a single token with no spaces: `/shop luxury <categoria>`.
 */

import { formatCopCurrency } from "../../shared/utils/currency/format-cop";

export interface Luxury {
  id: string;
  name: string;
  category: string;
  price: number;
  description?: string;
}

/**
 * High-cc bikes. Prices are the listed values divided by 20 so they sit
 * above weapons and stay inside the same economy. The turbine MTT is the vault ceiling.
 */
const LUXURY_DEFS: readonly Luxury[] = [
  // Superdeportivas
  {
    id: "ducati-panigale-v4-r",
    name: "Ducati Panigale V4 R",
    category: "deportiva",
    price: 48_000_000,
  },
  {
    id: "bmw-m-1000-rr",
    name: "BMW M 1000 RR",
    category: "deportiva",
    price: 42_000_000,
  },
  {
    id: "yamaha-yzf-r1m",
    name: "Yamaha YZF-R1M",
    category: "deportiva",
    price: 34_000_000,
  },
  {
    id: "aprilia-rsv4-factory",
    name: "Aprilia RSV4 Factory",
    category: "deportiva",
    price: 38_000_000,
  },
  {
    id: "kawasaki-ninja-zx-10rr",
    name: "Kawasaki Ninja ZX-10RR",
    category: "deportiva",
    price: 32_000_000,
  },
  {
    id: "honda-cbr1000rr-r-fireblade-sp",
    name: "Honda CBR1000RR-R Fireblade SP",
    category: "deportiva",
    price: 44_000_000,
  },
  {
    id: "suzuki-gsx-r1000r",
    name: "Suzuki GSX-R1000R",
    category: "deportiva",
    price: 28_000_000,
  },
  {
    id: "mv-agusta-f4-rc",
    name: "MV Agusta F4 RC",
    category: "deportiva",
    price: 90_000_000,
  },

  // Hyperbikes
  {
    id: "kawasaki-ninja-h2r",
    name: "Kawasaki Ninja H2R",
    category: "hyper",
    price: 160_000_000,
  },
  {
    id: "kawasaki-ninja-h2",
    name: "Kawasaki Ninja H2",
    category: "hyper",
    price: 80_000_000,
  },
  {
    id: "suzuki-hayabusa",
    name: "Suzuki Hayabusa",
    category: "hyper",
    price: 30_000_000,
  },
  {
    id: "kawasaki-ninja-zx-14r",
    name: "Kawasaki Ninja ZX-14R",
    category: "hyper",
    price: 26_000_000,
  },
  {
    id: "mtt-420-rr",
    name: "MTT 420-RR",
    category: "hyper",
    price: 400_000_000,
  },

  // Hyper-naked
  {
    id: "ducati-streetfighter-v4-sp2",
    name: "Ducati Streetfighter V4 SP2",
    category: "naked",
    price: 58_000_000,
  },
  {
    id: "ktm-1390-super-duke-r-evo",
    name: "KTM 1390 Super Duke R Evo",
    category: "naked",
    price: 36_000_000,
  },
  {
    id: "aprilia-tuono-v4-factory",
    name: "Aprilia Tuono V4 Factory",
    category: "naked",
    price: 40_000_000,
  },
  {
    id: "bmw-m-1000-r",
    name: "BMW M 1000 R",
    category: "naked",
    price: 42_000_000,
  },
  {
    id: "triumph-speed-triple-1200-rs",
    name: "Triumph Speed Triple 1200 RS",
    category: "naked",
    price: 28_000_000,
  },
  {
    id: "yamaha-mt-10-sp",
    name: "Yamaha MT-10 SP",
    category: "naked",
    price: 24_000_000,
  },
  {
    id: "kawasaki-z-h2",
    name: "Kawasaki Z H2",
    category: "naked",
    price: 46_000_000,
  },
  {
    id: "mv-agusta-brutale-1000-rr",
    name: "MV Agusta Brutale 1000 RR",
    category: "naked",
    price: 70_000_000,
  },

  // Maxitrail
  {
    id: "bmw-r-1300-gs-adventure",
    name: "BMW R 1300 GS Adventure",
    category: "adventure",
    price: 36_000_000,
  },
  {
    id: "ktm-1290-super-adventure-r",
    name: "KTM 1290 Super Adventure R",
    category: "adventure",
    price: 32_000_000,
  },
  {
    id: "ducati-multistrada-v4-rally",
    name: "Ducati Multistrada V4 Rally",
    category: "adventure",
    price: 38_000_000,
  },
  {
    id: "triumph-tiger-1200-rally-explorer",
    name: "Triumph Tiger 1200 Rally Explorer",
    category: "adventure",
    price: 30_000_000,
  },
  {
    id: "honda-africa-twin-adventure-sports",
    name: "Honda Africa Twin Adventure Sports",
    category: "adventure",
    price: 24_000_000,
  },
  {
    id: "harley-davidson-pan-america-1250",
    name: "Harley-Davidson Pan America 1250 Special",
    category: "adventure",
    price: 26_000_000,
  },
  {
    id: "yamaha-super-tenere-1200",
    name: "Yamaha Super Ténéré 1200",
    category: "adventure",
    price: 22_000_000,
  },

  // Enduro
  {
    id: "ktm-690-enduro-r",
    name: "KTM 690 Enduro R",
    category: "enduro",
    price: 16_000_000,
  },
  {
    id: "husqvarna-701-enduro",
    name: "Husqvarna 701 Enduro",
    category: "enduro",
    price: 16_000_000,
  },
  {
    id: "gasgas-es-700",
    name: "GasGas ES 700",
    category: "enduro",
    price: 15_000_000,
  },
  {
    id: "ktm-450-rally-replica",
    name: "KTM 450 Rally Replica",
    category: "enduro",
    price: 50_000_000,
  },
  {
    id: "honda-crf450rl",
    name: "Honda CRF450RL",
    category: "enduro",
    price: 14_000_000,
  },
  {
    id: "bmw-hp2-enduro",
    name: "BMW HP2 Enduro",
    category: "enduro",
    price: 120_000_000,
  },
  {
    id: "yamaha-tenere-700-world-raid",
    name: "Yamaha Ténéré 700 World Raid",
    category: "enduro",
    price: 18_000_000,
  },

  // Sport-touring
  {
    id: "bmw-k-1600-gtl",
    name: "BMW K 1600 GTL",
    category: "turismo",
    price: 48_000_000,
  },
  {
    id: "honda-gold-wing-tour",
    name: "Honda Gold Wing Tour",
    category: "turismo",
    price: 60_000_000,
  },
  {
    id: "kawasaki-ninja-h2-sx-se",
    name: "Kawasaki Ninja H2 SX SE",
    category: "turismo",
    price: 55_000_000,
  },
  {
    id: "yamaha-fjr1300",
    name: "Yamaha FJR1300",
    category: "turismo",
    price: 20_000_000,
  },
  {
    id: "suzuki-gsx-s1000gt",
    name: "Suzuki GSX-S1000GT",
    category: "turismo",
    price: 20_000_000,
  },

  // Cruiser
  {
    id: "triumph-rocket-3-gt",
    name: "Triumph Rocket 3 GT",
    category: "cruiser",
    price: 52_000_000,
  },
  {
    id: "ducati-diavel-v4",
    name: "Ducati Diavel V4",
    category: "cruiser",
    price: 40_000_000,
  },
  {
    id: "yamaha-vmax-1700",
    name: "Yamaha VMAX 1700",
    category: "cruiser",
    price: 34_000_000,
  },
  {
    id: "harley-davidson-breakout-117",
    name: "Harley-Davidson Breakout 117",
    category: "cruiser",
    price: 30_000_000,
  },
  {
    id: "harley-davidson-road-glide-cvo",
    name: "Harley-Davidson Road Glide CVO",
    category: "cruiser",
    price: 58_000_000,
  },
  {
    id: "indian-pursuit",
    name: "Indian Pursuit",
    category: "cruiser",
    price: 36_000_000,
  },
  {
    id: "indian-chief-bobber-dark-horse",
    name: "Indian Chief Bobber Dark Horse",
    category: "cruiser",
    price: 28_000_000,
  },

  // Retro
  {
    id: "bmw-r-12-ninet",
    name: "BMW R 12 nineT",
    category: "retro",
    price: 26_000_000,
  },
  {
    id: "triumph-thruxton-rs",
    name: "Triumph Thruxton RS",
    category: "retro",
    price: 24_000_000,
  },
  {
    id: "kawasaki-z900rs",
    name: "Kawasaki Z900RS",
    category: "retro",
    price: 18_000_000,
  },
];

export const LUXURIES: readonly Luxury[] = LUXURY_DEFS.map((item) => ({
  ...item,
  price: Math.max(1, Math.round(item.price / 20)),
}));

export const LUXURY_SELL_RATE = 0.9;

export function luxurySellPrice(price: number): number {
  if (!Number.isFinite(price) || price <= 0) return 0;
  return Math.floor(price * LUXURY_SELL_RATE);
}

export function formatLuxuryPrice(price: number): string {
  return formatCopCurrency(price);
}

export function normalizeLuxuryCategory(raw: string): string {
  return raw.trim().toLowerCase();
}

export function getLuxuryCategories(
  catalog: readonly Luxury[] = LUXURIES,
): string[] {
  const seen = new Set<string>();
  const categories: string[] = [];
  for (const item of catalog) {
    const category = normalizeLuxuryCategory(item.category);
    if (seen.has(category)) continue;
    seen.add(category);
    categories.push(category);
  }
  return categories;
}

export function getLuxuriesByCategory(
  category: string,
  catalog: readonly Luxury[] = LUXURIES,
): Luxury[] {
  const key = normalizeLuxuryCategory(category);
  return catalog.filter(
    (item) => normalizeLuxuryCategory(item.category) === key,
  );
}

/** 1-based index inside a category. */
export function getLuxuryByCategoryIndex(
  category: string,
  index: number,
  catalog: readonly Luxury[] = LUXURIES,
): Luxury | undefined {
  if (!Number.isInteger(index) || index < 1) return undefined;
  return getLuxuriesByCategory(category, catalog)[index - 1];
}

export function ownsLuxury(
  ownedIds: readonly string[] | undefined,
  id: string,
): boolean {
  return (ownedIds ?? []).includes(id);
}

/** Same id cannot be bought twice. Another id in the same category can. */
export function canBuyLuxury(
  ownedIds: readonly string[] | undefined,
  id: string,
): boolean {
  return !ownsLuxury(ownedIds, id);
}

/** Sum of purchase prices for luxuries the player already owns. */
export function protectedLuxuryValue(
  ownedIds: readonly string[] | undefined,
  catalog: readonly Luxury[] = LUXURIES,
): number {
  const owned = new Set(ownedIds ?? []);
  let total = 0;
  for (const item of catalog) {
    if (owned.has(item.id)) total += item.price;
  }
  return total;
}
