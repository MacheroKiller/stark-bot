import type { WeaponTier } from "../../../core/player/weapons.catalog";

export function parseSwordTier(raw: string | undefined): WeaponTier | null {
  if (!raw || !/^\d+$/.test(raw)) return null;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1 || n > 10) return null;
  return n as WeaponTier;
}

export function parseIndex(raw: string | undefined): number | null {
  if (!raw || !/^\d+$/.test(raw)) return null;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1) return null;
  return n;
}
