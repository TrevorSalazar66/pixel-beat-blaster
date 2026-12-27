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
    <div className="safe-mobile-shell absolute inset-0 z-40 flex flex-col gap-3 overflow-y-auto bg-background/97 p-3 backdrop-blur-sm sm:p-4">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <h2 className="truncate font-pixel text-xs uppercase text-neon-magenta drop-shadow-[0_0_12px_rgba(255,61,240,0.6)]">
          Channel Rack
        </h2>
        <div className="flex shrink-0 items-center gap-3">
          <span className="font-pixel text-[9px] text-neon-yellow">{bpm} BPM</span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-sm border border-neon-cyan px-3 py-1.5 font-pixel text-[8px] uppercase text-neon-cyan hover:bg-neon-cyan/20"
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
            className={`rounded-sm border px-3 py-1.5 font-pixel text-[7px] uppercase ${
              mode === m
                ? "border-neon-cyan bg-neon-cyan/15 text-neon-cyan"
                : "border-muted text-muted-foreground"
            }`}
          >
            {m === "place" ? "Colocar" : "Remover"}
          </button>
        ))}
        {sel && (
          <span className="font-pixel text-[7px] text-neon-yellow">
            {VARIANTS[sel.track][sel.variant]}
            {sel.rare ? " · PLUS (+)" : ""}
          </span>
        )}
      </div>

      <div className="-mx-1 overflow-x-auto px-1 pb-1">
        <div className="flex min-w-[440px] flex-col gap-2">
          {TRACKS.map((track, t) => (
            <div key={track.id} className="flex items-center gap-2">
              <div
                className="w-14 shrink-0 font-pixel text-[7px] uppercase leading-tight sm:w-24 sm:text-[8px]"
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
                      className="flex h-9 items-center justify-center rounded-xs border font-pixel text-[6px] transition-all sm:h-8 sm:text-[7px]"
                      style={{
                        borderColor:
                          currentStep === s ? "#ffffff" : isTarget ? track.color : `${track.color}55`,
                        background: cell ? (cell.rare ? "#ffffff" : track.color) : "transparent",
                        boxShadow: cell ? `0 0 12px ${track.color}` : "none",
                        opacity: cell ? 1 : isTarget ? 0.6 : 0.3,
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

      <div className="rounded-lg border border-neon-purple/40 bg-panel p-3">
        <div className="mb-3 font-pixel text-[8px] uppercase tracking-widest text-neon-purple">
          Mochila de Blocos (A · B · C · +)
        </div>
        <div className="flex flex-wrap gap-2.5">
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
                  className="flex h-16 w-20 flex-col items-center justify-center gap-1 rounded-md border font-pixel text-[7px] uppercase"
                  style={{
                    borderColor: rare ? "#ffffff" : track.color,
                    background: active ? `${track.color}33` : "transparent",
                    color: track.color,
                    boxShadow: active ? `0 0 14px ${track.color}` : "none",
                  }}
                >
                  <span
                    className="flex h-5 min-w-5 items-center justify-center rounded-[2px] px-1 text-[6px] text-background"
                    style={{
                      background: rare ? "#ffffff" : track.color,
                      boxShadow: `0 0 10px ${track.color}`,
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

      <p className="font-pixel text-[7px] leading-relaxed text-muted-foreground">
        Blocos vão de A até C, cada um com versão pura e Plus (+). Versões Plus (+) são raras e
        adicionam dano extra e congelamento ultracurto. O loop continua tocando em background.
      </p>
    </div>
  );
}
