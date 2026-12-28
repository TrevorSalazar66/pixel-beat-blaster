import type { TrackId } from "@/lib/chiptune";
import { TRACKS, VARIANTS, blockTag, type Variant } from "../tracks";

export type ConsumableId = "heal_cell" | "overdrive_battery" | "ghost_capsule" | "phase_key";

export type RelicId =
  | "note_magnet"
  | "insulated_sole"
  | "preamp"
  | "synth_boots"
  | "rhythm_capacitor"
  | "synth_heart";

export type ConsumableDef = {
  id: ConsumableId;
  name: string;
  desc: string;
  cost: number;
  color: string;
  icon: string;
};

export type RelicDef = {
  id: RelicId;
  name: string;
  desc: string;
  cost: number;
  color: string;
  icon: string;
  stackable: boolean;
  maxStacks?: number;
  rare?: boolean;
};

export const MAX_CONSUMABLES = 4;

export const CONSUMABLE_DEFS: ConsumableDef[] = [
  {
    id: "heal_cell",
    name: "Célula de Cura",
    desc: "Restaura +1 HP imediatamente.",
    cost: 12,
    color: "#ff2e5b",
    icon: "♥",
  },
  {
    id: "overdrive_battery",
    name: "Bateria Overdrive",
    desc: "+25 BPM e +30% de dano por 10s.",
    cost: 18,
    color: "#ffe23d",
    icon: "⚡",
  },
  {
    id: "ghost_capsule",
    name: "Cápsula Fantasma",
    desc: "Concede +3 de Vida Fantasma por 4s.",
    cost: 16,
    color: "#2ec8ff",
    icon: "◈",
  },
  {
    id: "phase_key",
    name: "Chave de Fase",
    desc: "Limpa projéteis inimigos da tela + 1s de respiro.",
    cost: 16,
    color: "#b14dff",
    icon: "✦",
  },
];

export const RELIC_DEFS: RelicDef[] = [
  {
    id: "note_magnet",
    name: "Ímã de Notas",
    desc: "3× raio de atração de moedas e +25% chance de moeda extra por abate.",
    cost: 22,
    color: "#ffe23d",
    icon: "♪",
    stackable: false,
  },
  {
    id: "insulated_sole",
    name: "Sola Isolante",
    desc: "-50% duração de gelo/ácido e espinhos demoram o dobro para ferir.",
    cost: 20,
    color: "#66e0ff",
    icon: "❄",
    stackable: false,
  },
  {
    id: "preamp",
    name: "Pré-Amp Portátil",
    desc: "+15% de dano global em todas as trilhas do Mix (acumulável).",
    cost: 24,
    color: "#ff3df0",
    icon: "▲",
    stackable: true,
  },
  {
    id: "synth_boots",
    name: "Botas Synth",
    desc: "+15% de velocidade de movimento base (até 3×).",
    cost: 20,
    color: "#3dff9e",
    icon: "»",
    stackable: true,
    maxStacks: 3,
  },
  {
    id: "rhythm_capacitor",
    name: "Condensador",
    desc: "+1 Vida Fantasma extra nos blocos de escudo e impulso+.",
    cost: 24,
    color: "#2ec8ff",
    icon: "⬡",
    stackable: true,
    maxStacks: 3,
  },
  {
    id: "synth_heart",
    name: "Coração Sintético",
    desc: "+1 HP Máximo permanente e restaura +1 HP.",
    cost: 34,
    color: "#ff2e5b",
    icon: "✚",
    stackable: true,
    rare: true,
  },
];

export const getConsumable = (id: ConsumableId) =>
  CONSUMABLE_DEFS.find((c) => c.id === id) ?? CONSUMABLE_DEFS[0]!;

export const getRelic = (id: RelicId) => RELIC_DEFS.find((r) => r.id === id) ?? RELIC_DEFS[0]!;

/** Escala de preco suave: base * (1 + (andar - 1) * 0.30) */
export const scaledPrice = (base: number, level: number) =>
  Math.max(base, Math.round(base * (1 + Math.max(0, level - 1) * 0.3)));

export const rerollPrice = (level: number, rerolls: number) =>
  Math.round((8 + rerolls * 6) * (1 + Math.max(0, level - 1) * 0.2));

export const recycleValue = (variant: Variant, rare: boolean) =>
  rare ? 12 : variant === 0 ? 3 : 6;

/** Valor de venda na loja (abaixo do preco de mercado). */
export const sellConsumableValue = (id: ConsumableId, level: number) =>
  Math.max(4, Math.round(scaledPrice(getConsumable(id).cost, level) * 0.45));

export const sellBlockValue = (variant: Variant, rare: boolean) =>
  rare ? 10 : variant === 0 ? 2 : 5;

export type ShopOffer =
  | {
      uid: string;
      kind: "consumable";
      consumableId: ConsumableId;
      name: string;
      desc: string;
      cost: number;
      color: string;
      icon: string;
      sold: boolean;
    }
  | {
      uid: string;
      kind: "relic";
      relicId: RelicId;
      name: string;
      desc: string;
      cost: number;
      color: string;
      icon: string;
      sold: boolean;
    }
  | {
      uid: string;
      kind: "block";
      track: TrackId;
      variant: Variant;
      rare: boolean;
      name: string;
      desc: string;
      cost: number;
      color: string;
      icon: string;
      sold: boolean;
    }
  | {
      uid: string;
      kind: "bpm";
      name: string;
      desc: string;
      cost: number;
      color: string;
      icon: string;
      sold: boolean;
    };

let offerUid = 0;

/** Gera vitrine de 4 itens balanceados: 1 Consumivel, 1 Bloco (B/C ou +), 1 Reliquia, 1 Melhoria (BPM ou Coracao raro). */
export function generateShopOffers(
  level: number,
  ownedRelics: Partial<Record<RelicId, number>>,
): ShopOffer[] {
  const offers: ShopOffer[] = [];

  // 1. Consumivel
  const cons = CONSUMABLE_DEFS[Math.floor(Math.random() * CONSUMABLE_DEFS.length)]!;
  offers.push({
    uid: `o${offerUid++}`,
    kind: "consumable",
    consumableId: cons.id,
    name: cons.name,
    desc: cons.desc,
    cost: scaledPrice(cons.cost, level),
    color: cons.color,
    icon: cons.icon,
    sold: false,
  });

  // 2. Bloco (40% Plus +, 60% variacao B ou C)
  const tr = TRACKS[Math.floor(Math.random() * TRACKS.length)]!;
  const isPlus = Math.random() < 0.4;
  const variant: Variant = isPlus
    ? (Math.floor(Math.random() * 3) as Variant)
    : Math.random() < 0.5
      ? 1
      : 2;
  const tag = blockTag(variant, isPlus);
  offers.push({
    uid: `o${offerUid++}`,
    kind: "block",
    track: tr.id,
    variant,
    rare: isPlus,
    name: `Bloco ${tr.short} ${tag}`,
    desc: `${VARIANTS[tr.id][variant]}${isPlus ? " — Versão Plus (+)" : ""}`,
    cost: scaledPrice(isPlus ? 24 : 15, level),
    color: isPlus ? "#ffffff" : tr.color,
    icon: tag,
    sold: false,
  });

  // 3. Reliquia Passiva disponivel
  const availRelics = RELIC_DEFS.filter((r) => {
    if (r.rare) return false;
    const count = ownedRelics[r.id] ?? 0;
    if (!r.stackable && count > 0) return false;
    if (r.maxStacks && count >= r.maxStacks) return false;
    return true;
  });
  const relPool = availRelics.length > 0 ? availRelics : [getRelic("preamp")];
  const rel = relPool[Math.floor(Math.random() * relPool.length)]!;
  offers.push({
    uid: `o${offerUid++}`,
    kind: "relic",
    relicId: rel.id,
    name: rel.name,
    desc: rel.desc,
    cost: scaledPrice(rel.cost, level),
    color: rel.color,
    icon: rel.icon,
    sold: false,
  });

  // 4. Melhoria (35% chance de Coracao Sintetico raro +1 HP Max; 65% BPM +10)
  if (Math.random() < 0.35) {
    const heart = getRelic("synth_heart");
    offers.push({
      uid: `o${offerUid++}`,
      kind: "relic",
      relicId: heart.id,
      name: heart.name,
      desc: heart.desc,
      cost: scaledPrice(heart.cost, level),
      color: heart.color,
      icon: heart.icon,
      sold: false,
    });
  } else {
    offers.push({
      uid: `o${offerUid++}`,
      kind: "bpm",
      name: "BPM +10",
      desc: "Aumenta permanentemente o ritmo da run em +10 BPM.",
      cost: scaledPrice(15, level),
      color: "#ffe23d",
      icon: "♫",
      sold: false,
    });
  }

  return offers;
}
