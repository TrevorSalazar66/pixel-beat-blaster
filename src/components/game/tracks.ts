import type { TrackId } from "@/lib/chiptune";

export type Track = {
  id: TrackId;
  label: string;
  short: string;
  color: string;
};

export const TRACKS: Track[] = [
  { id: "kick", label: "Kick / Ataque", short: "KICK", color: "#ff2e5b" },
  { id: "snare", label: "Snare / Controle", short: "SNARE", color: "#2ec8ff" },
  { id: "hat", label: "Hi-Hat / Rápido", short: "HAT", color: "#ffe23d" },
  { id: "synth", label: "Synth / Área", short: "SYNTH", color: "#b14dff" },
];

export const STEPS = 16;

/** 0 = A, 1 = B, 2 = C (cada um possui versão pura e versão Plus "+") */
export type Variant = 0 | 1 | 2;

/** A step slot: empty (null) or holding a sound block. */
export type Cell = null | { rare: boolean; variant: Variant };
export type Pattern = Cell[][];

export const VARIANTS: Record<TrackId, [string, string, string]> = {
  kick: ["Kick A (Pesado)", "Kick B (Sub-Kick)", "Kick C (Explosivo)"],
  snare: ["Snare A (Pulso Slow)", "Snare B (Escudo)", "Snare C (Marca)"],
  hat: ["Hat A (Leque)", "Hat B (Impulso)", "Hat C (Teleguiado)"],
  synth: ["Synth A (Poça Sonora)", "Synth B (Laser)", "Synth C (Vamp Bass)"],
};

export const VARIANT_TAG = ["A", "B", "C"] as const;

export const blockTag = (variant: Variant, rare: boolean) =>
  `${VARIANT_TAG[variant]}${rare ? "+" : ""}`;

export type BlockKey = `${TrackId}:${Variant}:${0 | 1}`;
export type BlockInventory = Partial<Record<BlockKey, number>>;

export const blockKey = (track: TrackId, variant: Variant, rare: boolean): BlockKey =>
  `${track}:${variant}:${rare ? 1 : 0}`;

export const getBlockCount = (
  inv: BlockInventory,
  track: TrackId,
  variant: Variant,
  rare: boolean,
) => inv[blockKey(track, variant, rare)] ?? 0;

export const ALL_BLOCK_SPECS: ReadonlyArray<{ variant: Variant; rare: boolean }> = [
  { variant: 0, rare: false },
  { variant: 0, rare: true },
  { variant: 1, rare: false },
  { variant: 1, rare: true },
  { variant: 2, rare: false },
  { variant: 2, rare: true },
];

const b = (rare = false, variant: Variant = 0): Cell => ({ rare, variant });
const _ = null;

export const createPattern = (): Pattern => [
  [b(), _, _, _, b(), _, _, _, b(), _, _, _, b(), _, _, _],
  [_, _, _, _, b(), _, _, _, _, _, _, _, b(), _, _, _],
  [_, _, b(), _, _, _, b(), _, _, _, b(), _, _, _, b(), _],
  [_, _, _, _, _, _, _, _, _, _, _, _, _, _, b(), _],
];

export const countNotes = (p: Pattern) =>
  p.reduce((acc, row) => acc + row.filter(Boolean).length, 0);
