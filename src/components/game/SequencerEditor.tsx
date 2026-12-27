import { useState } from "react";
import type { TrackId } from "@/lib/chiptune";
import {
  ALL_BLOCK_SPECS,
  STEPS,
  TRACKS,
  VARIANTS,
  blockTag,
  getBlockCount,
  type BlockInventory,
  type Pattern,
  type Variant,
} from "./tracks";

type Sel = { track: TrackId; rare: boolean; variant: Variant } | null;
type Mode = "place" | "remove";

type Props = {
  pattern: Pattern;
  inventory: BlockInventory;
  bpm: number;
  currentStep: number;
  onPlace: (
    trackIndex: number,
    step: number,
    block: { track: TrackId; rare: boolean; variant: Variant },
  ) => void;
  onRemove: (trackIndex: number, step: number) => void;
  onClose: () => void;
  infiniteBlocks?: boolean;
};

export function SequencerEditor({
  pattern,
  inventory,
  bpm,
  currentStep,
  onPlace,
  onRemove,
  onClose,
  infiniteBlocks = false,
}: Props) {
  const [sel, setSel] = useState<Sel>(null);
  const [mode, setMode] = useState<Mode>("place");

  const clickSlot = (t: number, s: number) => {
    const trackId = TRACKS[t]?.id;
    if (!trackId) return;
    const cell = pattern[t]?.[s] ?? null;
    if (mode === "remove") {
      if (cell) onRemove(t, s);
      return;
    }
    if (sel) {
      if (sel.track !== trackId) return;
      onPlace(t, s, sel);
      if (!infiniteBlocks) {
        const left = getBlockCount(inventory, sel.track, sel.variant, sel.rare);
        if (left - 1 <= 0) setSel(null);
      }
    } else if (cell) {
      onRemove(t, s);
    }
  };

  const hasAnyBlock =
    infiniteBlocks ||
    TRACKS.some((t) =>
      ALL_BLOCK_SPECS.some(({ variant, rare }) => getBlockCount(inventory, t.id, variant, rare) > 0),
    );

  return (
    <div className="safe-mobile-shell absolute inset-0 z-40 flex h-full flex-col gap-2 overflow-hidden bg-background/97 p-2.5 backdrop-blur-sm sm:gap-3 sm:p-4">
      {/* Cabeçalho + Grade do Channel Rack sempre fixos no topo (nunca tampados pela mochila) */}
      <div className="flex shrink-0 flex-col gap-2">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
          <h2 className="truncate font-pixel text-[11px] uppercase text-neon-magenta drop-shadow-[0_0_12px_rgba(255,61,240,0.6)] sm:text-xs">
            Channel Rack
          </h2>
          <div className="flex shrink-0 items-center gap-2">
            <span className="font-pixel text-[8px] text-neon-yellow sm:text-[9px]">{bpm} BPM</span>
            <button
              type="button"
              onClick={onClose}
              className="rounded-sm border border-neon-cyan px-2.5 py-1.5 font-pixel text-[8px] uppercase text-neon-cyan hover:bg-neon-cyan/20"
            >
              Fechar
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(["place", "remove"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`rounded-sm border px-2.5 py-1 font-pixel text-[7px] uppercase ${
                mode === m
                  ? "border-neon-cyan bg-neon-cyan/15 text-neon-cyan"
                  : "border-muted text-muted-foreground"
              }`}
            >
              {m === "place" ? "Colocar" : "Remover"}
            </button>
          ))}
          {sel && (
            <span className="truncate font-pixel text-[7px] text-neon-yellow">
              {VARIANTS[sel.track][sel.variant]}
              {sel.rare ? " · PLUS (+)" : ""}
            </span>
          )}
        </div>

        <div className="-mx-1 overflow-x-auto px-1 pb-1">
          <div className="flex min-w-[430px] flex-col gap-1.5">
            {TRACKS.map((track, t) => (
              <div key={track.id} className="flex items-center gap-1.5 sm:gap-2">
                <div
                  className="w-12 shrink-0 font-pixel text-[7px] uppercase leading-tight sm:w-20 sm:text-[8px]"
                  style={{ color: track.color }}
                >
                  {track.short}
                </div>
                <div className="grid min-w-0 flex-1 grid-cols-16 gap-1">
                  {Array.from({ length: STEPS }).map((_, s) => {
                    const cell = pattern[t]?.[s] ?? null;
                    const isTarget = sel?.track === track.id;
                    return (
                      <button
                        key={s}
                        type="button"
                        aria-label={`${track.short} passo ${s + 1}`}
                        onClick={() => clickSlot(t, s)}
                        className="flex h-8 items-center justify-center rounded-xs border font-pixel text-[6px] transition-all sm:h-8 sm:text-[7px]"
                        style={{
                          borderColor:
                            currentStep === s
                              ? "#ffffff"
                              : isTarget
                                ? track.color
                                : `${track.color}55`,
                          background: cell ? (cell.rare ? "#ffffff" : track.color) : "transparent",
                          boxShadow: cell ? `0 0 10px ${track.color}` : "none",
                          opacity: cell ? 1 : isTarget ? 0.65 : 0.3,
                          color: "#0d0f18",
                        }}
                      >
                        {cell ? blockTag(cell.variant, cell.rare) : ""}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Mochila de Blocos com scroll próprio independente */}
      <div className="flex min-h-0 flex-1 flex-col rounded-lg border border-neon-purple/40 bg-panel p-2.5 sm:p-3">
        <div className="mb-2 flex shrink-0 items-center justify-between gap-2 font-pixel text-[7px] uppercase tracking-widest text-neon-purple sm:text-[8px]">
          <span>Mochila de Blocos (A · B · C · +)</span>
          <span className="text-[6px] text-muted-foreground">role para ver mais</span>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto pr-1">
          <div className="flex flex-wrap gap-2">
            {TRACKS.flatMap((track) =>
              ALL_BLOCK_SPECS.map(({ variant, rare }) => {
                const count = infiniteBlocks
                  ? 999
                  : getBlockCount(inventory, track.id, variant, rare);
                if (count <= 0) return null;
                const active =
                  sel?.track === track.id && sel.rare === rare && sel.variant === variant;
                const tag = blockTag(variant, rare);
                return (
                  <button
                    key={`${track.id}-${variant}-${rare ? 1 : 0}`}
                    type="button"
                    title={`${VARIANTS[track.id][variant]}${rare ? " — Versão Plus (+)" : ""}`}
                    onClick={() => {
                      setSel(active ? null : { track: track.id, rare, variant });
                      setMode("place");
                    }}
                    className="flex h-14 w-[74px] flex-col items-center justify-center gap-0.5 rounded-md border font-pixel text-[6px] uppercase sm:h-16 sm:w-20 sm:gap-1 sm:text-[7px]"
                    style={{
                      borderColor: rare ? "#ffffff" : track.color,
                      background: active ? `${track.color}33` : "transparent",
                      color: track.color,
                      boxShadow: active ? `0 0 12px ${track.color}` : "none",
                    }}
                  >
                    <span
                      className="flex h-4 min-w-5 items-center justify-center rounded-[2px] px-1 text-[6px] text-background"
                      style={{
                        background: rare ? "#ffffff" : track.color,
                        boxShadow: `0 0 8px ${track.color}`,
                      }}
                    >
                      {tag}
                    </span>
                    <span>
                      {track.short} {tag}
                    </span>
                    <span className="text-muted-foreground">
                      {infiniteBlocks ? "∞" : `x${count}`}
                    </span>
                  </button>
                );
              }),
            )}
            {!hasAnyBlock && (
              <span className="font-pixel text-[8px] text-muted-foreground">
                Mochila vazia — limpe salas de combate para coletar blocos A.
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
