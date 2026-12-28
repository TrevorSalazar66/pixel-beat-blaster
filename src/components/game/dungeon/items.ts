import type { TrackId } from "@/lib/chiptune";
import { TRACKS, VARIANTS, blockTag, type Variant } from "../tracks";

export type ConsumableId = "heal_cell" | "overdrive_battery" | "ghost_capsule" | "phase_key";
export type ConsumableInventory = Partial<Record<ConsumableId, number>>;

export const totalConsumables = (inv: ConsumableInventory): number =>
  Object.values(inv).reduce((acc, n) => acc + (n ?? 0), 0);

/** Descricao detalhada dos efeitos de cada bloco (A/A+, B/B+, C/C+) para o modal de detalhes. */
export const BLOCK_DETAIL_DESC: Record<string, { title: string; traits: string[]; effect: string }> = {
  "kick:0:0": { title: "Kick A — Pesado", traits: ["Trilha: KICK", "Tipo: Base (A)", "Dano: 12"], effect: "Disparo frontal pesado de alto impacto em linha reta." },
  "kick:0:1": { title: "Kick A+ — Perfurador", traits: ["Trilha: KICK", "Tipo: Plus (+)", "Perfura +20%/alvo"], effect: "Atravessa múltiplos inimigos aumentando o dano a cada alvo perfurado." },
  "kick:1:0": { title: "Kick B — Sub-Kick", traits: ["Trilha: KICK", "Tipo: Variação (B)", "3 ricochetes"], effect: "Dispara 2 projéteis em ângulo que ricocheteiam nas paredes." },
  "kick:1:1": { title: "Kick B+ — Ricochete Crescente", traits: ["Trilha: KICK", "Tipo: Plus (+)", "5 ricochetes (+30%)"], effect: "Cada ricochete aumenta o dano e a velocidade do projétil." },
  "kick:2:0": { title: "Kick C — Explosivo", traits: ["Trilha: KICK", "Tipo: Variação (C)", "Dano em área"], effect: "Bomba lenta que detona em explosão circular ao impactar ou expirar." },
  "kick:2:1": { title: "Kick C+ — Fragmentação", traits: ["Trilha: KICK", "Tipo: Plus (+)", "6 estilhaços"], effect: "Explosão em área que libera 6 estilhaços radiais ao detonar." },
  "snare:0:0": { title: "Snare A — Pulso Slow", traits: ["Trilha: SNARE", "Tipo: Base (A)", "Slow 2.0s"], effect: "Onda circular que desacelera inimigos na área sem empurrá-los." },
  "snare:0:1": { title: "Snare A+ — Criopulso", traits: ["Trilha: SNARE", "Tipo: Plus (+)", "Congela 0.45s"], effect: "Onda criogênica que congela inimigos brevemente e aplica lentidão." },
  "snare:1:0": { title: "Snare B — Escudo", traits: ["Trilha: SNARE", "Tipo: Variação (B)", "+2 Vida Fantasma"], effect: "Concede Vida Fantasma quebrável enquanto o cursor do BPM estiver neste bloco." },
  "snare:1:1": { title: "Snare B+ — Contra-Ataque", traits: ["Trilha: SNARE", "Tipo: Plus (+)", "+3 Vida Fantasma"], effect: "Vida Fantasma reforçada que libera pulso de contra-ataque ao absorver dano." },
  "snare:2:0": { title: "Snare C — Marca", traits: ["Trilha: SNARE", "Tipo: Variação (C)", "+40% dano recebido"], effect: "Marca inimigos próximos por 3s, amplificando todo dano recebido." },
  "snare:2:1": { title: "Snare C+ — Ressonância", traits: ["Trilha: SNARE", "Tipo: Plus (+)", "+65% + cadeia"], effect: "Inimigos marcados recebem +65% de dano e explodem ao morrer espalhando a marca." },
  "hat:0:0": { title: "Hat A — Leque", traits: ["Trilha: HAT", "Tipo: Base (A)", "3 projéteis rápidos"], effect: "Rajada rápida em leque triplo de alta velocidade." },
  "hat:0:1": { title: "Hat A+ — Rajada de 5", traits: ["Trilha: HAT", "Tipo: Plus (+)", "5 projéteis ultrarrápidos"], effect: "Leque amplo de 5 tiros ultrarrápidos com dano elevado." },
  "hat:1:0": { title: "Hat B — Impulso", traits: ["Trilha: HAT", "Tipo: Variação (B)", "+40% vel. + flancos"], effect: "Pico curto de agilidade (+40% velocidade) e 2 agulhas laterais rápidas." },
  "hat:1:1": { title: "Hat B+ — Turbo Fantasma", traits: ["Trilha: HAT", "Tipo: Plus (+)", "+60% vel. + 1 Fantasma"], effect: "Pico alto de agilidade, +1 Vida Fantasma no passo e 2 pós-imagens explosivas." },
  "hat:2:0": { title: "Hat C — Teleguiado", traits: ["Trilha: HAT", "Tipo: Variação (C)", "2 projéteis homing"], effect: "Dispara 2 triângulos teleguiados que perseguem o inimigo mais próximo." },
  "hat:2:1": { title: "Hat C+ — Enxame", traits: ["Trilha: HAT", "Tipo: Plus (+)", "4 projéteis homing"], effect: "Enxame de 4 projéteis teleguiados rápidos com alta precisão." },
  "synth:0:0": { title: "Synth A — Poça Sonora", traits: ["Trilha: SYNTH", "Tipo: Base (A)", "Dano contínuo 2s"], effect: "Cria uma poça de energia que causa dano periódico em área." },
  "synth:0:1": { title: "Synth A+ — Poça Expansiva", traits: ["Trilha: SYNTH", "Tipo: Plus (+)", "Expande + Burn 2.5s"], effect: "Poça que cresce continuamente e deixa dano residual nos inimigos." },
  "synth:1:0": { title: "Synth B — Laser", traits: ["Trilha: SYNTH", "Tipo: Variação (B)", "Feixe duplo"], effect: "Dispara feixes laser contínuos perfurantes para frente e para trás." },
  "synth:1:1": { title: "Synth B+ — Cruz Laser", traits: ["Trilha: SYNTH", "Tipo: Plus (+)", "4 feixes giratórios"], effect: "Cruz de 4 feixes laser que giram varrendo a arena." },
  "synth:2:0": { title: "Synth C — Vamp Bass", traits: ["Trilha: SYNTH", "Tipo: Variação (C)", "10% chance cura"], effect: "Orbes teleguiados com chance de restaurar +1 HP ao abater inimigos." },
  "synth:2:1": { title: "Synth C+ — Sifão", traits: ["Trilha: SYNTH", "Tipo: Plus (+)", "25% cura / +3 ♪"], effect: "Alta chance de drenar vida; se o HP estiver cheio, converte em +3 notas douradas." },
};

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
    desc: "+15% de dano global em todas as trilhas do Mix (até 4×, aditivo com Overdrive).",
    cost: 24,
    color: "#ff3df0",
    icon: "▲",
    stackable: true,
    maxStacks: 4,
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

/** Gera vitrine de 4 itens balanceados: 1 Consumivel, 1 Bloco (B/C ou +), 1 Reliquia, 1 Melhoria (BPM ate 200 ou Coracao raro). */
export function generateShopOffers(
  level: number,
  ownedRelics: Partial<Record<RelicId, number>>,
  currentBpm = 120,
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
  const relPool = availRelics.length > 0 ? availRelics : [getRelic("synth_heart")];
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

  // 4. Melhoria (Coracao Sintetico raro +1 HP Max; ou BPM +10 ate o teto de 200 BPM)
  if (currentBpm >= 200 || Math.random() < 0.35) {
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
      desc: "Aumenta permanentemente o ritmo da run em +10 BPM (máx. 200 BPM).",
      cost: scaledPrice(15, level),
      color: "#ffe23d",
      icon: "♫",
      sold: false,
    });
  }

  return offers;
}
