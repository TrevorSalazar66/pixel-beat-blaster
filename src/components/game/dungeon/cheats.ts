/** Códigos mestre: definições e estado de ativação (UI). */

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
  | "CM10";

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
];

export type CheatState = Partial<Record<CheatCode, boolean>>;

export const normalizeCode = (raw: string) => raw.trim().toUpperCase().replace(/\s+/g, "");

export const findCheat = (raw: string) =>
  CHEAT_DEFS.find((d) => d.code === normalizeCode(raw)) ?? null;
