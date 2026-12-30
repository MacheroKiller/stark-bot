import type { FishingProfile } from "../../database/interfaces/fishing-profile.interface";
import {
  DEFAULT_PLAYER_HP,
  type PlayerProfile,
} from "../../database/interfaces/player-profile.interface";
import { formatCopCurrency } from "../../shared/utils/currency/format-cop";
import { removeLidSuffix } from "../../shared/utils/jid/jid";
import { enchantLevelLabel, getRodById } from "../games/fishing";
import { canFight, combatReadyAt, formatWait } from "./hp-regen";
import { protectedLuxuryValue } from "./luxuries.catalog";
import { getWeaponById } from "./weapons.catalog";

export type PlayerProfileView = {
  jid: string;
  /** `null` for someone who never played: shown with starting values. */
  player: PlayerProfile | null;
  fishing: FishingProfile | null;
  balance: number;
  messages?: number;
  position?: number;
  /** Drug effects still running (only tracked while the casino is on). */
  activeDrugs: { name: string; remainingMs: number }[];
  casinoEnabled: boolean;
};

const sum = (stacks: readonly { qty: number }[] = []) =>
  stacks.reduce((total, stack) => total + stack.qty, 0);

/** `/player`: everything about a player in one short message. */
export function formatPlayerProfile(
  view: PlayerProfileView,
  now: Date = new Date(),
): string {
  const player = view.player;
  const hp = player?.hp ?? DEFAULT_PLAYER_HP;
  const lines = [`👤 *Jugador* @${removeLidSuffix(view.jid)}`, ""];

  const ready = !player || canFight(player, now);
  const readyAt = player ? combatReadyAt(player, now) : null;
  lines.push(
    `❤️ HP: *${hp}/${DEFAULT_PLAYER_HP}* · ` +
      (ready
        ? "listo para pelear"
        : `💀 fuera de combate${readyAt ? ` (vuelve en ~${formatWait(readyAt.getTime() - now.getTime())})` : ""}`),
  );

  const weapon = player?.equippedWeaponId
    ? getWeaponById(player.equippedWeaponId)
    : undefined;
  const owned = player?.ownedWeaponIds.length ?? 0;
  lines.push(
    weapon
      ? `⚔️ Espada: *${weapon.name}* (nivel ${weapon.tier}) · ${owned} compradas`
      : "⚔️ Sin espada en la mano",
  );

  const potions = sum(player?.inventory.potions);
  const drugs = sum(player?.inventory.drugs);
  lines.push(
    `🍺 Licores: ${potions}` +
      (view.casinoEnabled ? ` · 💊 Drogas: ${drugs}` : ""),
  );
  for (const drug of view.activeDrugs) {
    lines.push(
      `🧪 Efecto activo: *${drug.name}* (${formatWait(drug.remainingMs)})`,
    );
  }

  const luxuries = player?.ownedLuxuryIds ?? [];
  lines.push(
    luxuries.length > 0
      ? `💎 Lujos: ${luxuries.length} · protegido *${formatCopCurrency(protectedLuxuryValue(luxuries))}*`
      : "💎 Sin lujos",
  );
  lines.push(`💰 Balance: *${formatCopCurrency(view.balance)}*`);
  lines.push(formatFishingLine(view.fishing));

  if (view.messages !== undefined) {
    lines.push(
      `💬 Mensajes: ${view.messages}` +
        (view.position ? ` (puesto #${view.position})` : ""),
    );
  }
  return lines.join("\n");
}

function formatFishingLine(fishing: FishingProfile | null): string {
  const rod = fishing?.rodId ? getRodById(fishing.rodId) : undefined;
  if (!fishing || (!rod && fishing.xp === 0 && !fishing.hasAnvil)) {
    return "🎣 Todavía no pesca";
  }
  const { luckOfTheSea, lure } = fishing.rodEnchantments;
  const enchants = [
    luckOfTheSea > 0 ? `Luck ${enchantLevelLabel(luckOfTheSea)}` : null,
    lure > 0 ? `Lure ${enchantLevelLabel(lure)}` : null,
  ].filter(Boolean);
  return [
    rod
      ? `🎣 Caña: *${rod.name}*${enchants.length > 0 ? ` (${enchants.join(" · ")})` : ""}`
      : "🎣 Sin caña",
    `XP ${fishing.xp}`,
    fishing.hasAnvil ? "yunque ✅" : null,
  ]
    .filter(Boolean)
    .join(" · ");
}
