/** Códigos mestre: definições, estado de ativação e helpers de gameplay. */

export type CheatCode =
  | "CM1"
  | "CM2"
  | "CM3"
  | "CM4"
  | "CM5-A"
  | "CM5-B"
  | "CM5-C"
  | "CM6"
  | "CM7"
  | "CM8"
  | "CM9"
  | "CM10"
  | "CM11";

export type CheatDef = {
  code: CheatCode;
  label: string;
  /** true = liga/desliga; false = ação instantânea */
  toggle: boolean;
};

export const CHEAT_DEFS: CheatDef[] = [
  { code: "CM1", label: "Blocos musicais infinitos (todas as versões)", toggle: true },
  { code: "CM2", label: "Revelar todo o mapa", toggle: true },
  { code: "CM3", label: "Forçar loja neste andar", toggle: false },
  { code: "CM4", label: "Forçar forja neste andar", toggle: false },
  { code: "CM5-A", label: "Boss: O Maestro Subwoofer", toggle: true },
  { code: "CM5-B", label: "Boss: Sub-Esfera Ricochete", toggle: true },
  { code: "CM5-C", label: "Boss: Trigon Espiral", toggle: true },
  { code: "CM6", label: "God mode", toggle: true },
  { code: "CM7", label: "Dinheiro infinito", toggle: true },
  { code: "CM8", label: "Inimigos 1.5x (vida/dano/velocidade)", toggle: true },
  { code: "CM9", label: "Sem limite de inimigos por sala", toggle: true },
  { code: "CM10", label: "Inimigos 0.5x (vida/dano/velocidade)", toggle: true },
  { code: "CM11", label: "Todos os itens, relíquias e blocos (x999)", toggle: false },
];

export type CheatState = Partial<Record<CheatCode, boolean>>;

export const BOSS_CHEAT_MAP: Record<"CM5-A" | "CM5-B" | "CM5-C", string> = {
  "CM5-A": "boss_synth_lord",
  "CM5-B": "boss_bouncer",
  "CM5-C": "boss_trigon",
};

export const normalizeCode = (raw: string) => raw.trim().toUpperCase().replace(/\s+/g, "");

export const findCheat = (raw: string) =>
  CHEAT_DEFS.find((d) => d.code === normalizeCode(raw)) ?? null;

export const getForcedBossId = (cheats: CheatState): string | undefined => {
  if (cheats["CM5-A"]) return BOSS_CHEAT_MAP["CM5-A"];
  if (cheats["CM5-B"]) return BOSS_CHEAT_MAP["CM5-B"];
  if (cheats["CM5-C"]) return BOSS_CHEAT_MAP["CM5-C"];
  return undefined;
};

export const getEnemyMultiplier = (cheats: CheatState): number => {
  if (cheats.CM8) return 1.5;
  if (cheats.CM10) return 0.5;
  return 1;
};

export const toggleCheatState = (prev: CheatState, code: CheatCode): CheatState => {
  const nextVal = !prev[code];
  const next: CheatState = { ...prev, [code]: nextVal };

  if (nextVal) {
    if (code === "CM5-A" || code === "CM5-B" || code === "CM5-C") {
      next["CM5-A"] = code === "CM5-A";
      next["CM5-B"] = code === "CM5-B";
      next["CM5-C"] = code === "CM5-C";
    }
    if (code === "CM8") next.CM10 = false;
    if (code === "CM10") next.CM8 = false;
  }

  return next;
};
