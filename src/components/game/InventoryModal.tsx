import { useState } from "react";
import type { TrackId } from "@/lib/chiptune";
import {
  ALL_BLOCK_SPECS,
  TRACKS,
  VARIANTS,
  blockTag,
  getBlockCount,
  type BlockInventory,
  type Variant,
} from "./tracks";
import {
  MAX_CONSUMABLES,
  RELIC_DEFS,
  getConsumable,
  recycleValue,
  type ConsumableId,
  type RelicId,
} from "./dungeon/items";

type Props = {
  consumables: ConsumableId[];
  relics: Partial<Record<RelicId, number>>;
  blocks: BlockInventory;
  coins: number;
  infiniteCoins?: boolean;
  infiniteBlocks?: boolean;
  onUseConsumable: (index: number) => void;
  onRecycleBlock: (track: TrackId, variant: Variant, rare: boolean) => void;
  onOpenMix: () => void;
  onClose: () => void;
};

export function InventoryModal({
  consumables,
  relics,
  blocks,
  coins,
  infiniteCoins = false,
  infiniteBlocks = false,
  onUseConsumable,
  onRecycleBlock,
  onOpenMix,
  onClose,
}: Props) {
  const [tab, setTab] = useState<"consumables" | "relics" | "blocks">("consumables");
  const [msg, setMsg] = useState<string | null>(null);

  const ownedRelics = RELIC_DEFS.filter((r) => (relics[r.id] ?? 0) > 0);
  const ownedBlocks = TRACKS.flatMap((t) =>
    ALL_BLOCK_SPECS.map(({ variant, rare }) => ({
      track: t,
      variant,
      rare,
      count: getBlockCount(blocks, t.id, variant, rare),
    })),
  ).filter((b) => b.count > 0);

  return (
    <div className="safe-mobile-shell absolute inset-0 z-40 flex items-center justify-center bg-background/95 p-3 backdrop-blur-sm sm:p-4">
      <div className="flex max-h-[92dvh] w-full max-w-md flex-col gap-3 overflow-hidden rounded-lg border border-neon-yellow/60 bg-panel p-4">
        <div className="flex shrink-0 items-center justify-between gap-2">
          <div>
            <h2 className="font-pixel text-xs uppercase text-neon-yellow drop-shadow-[0_0_10px_rgba(255,226,61,0.6)]">
              Inventário
            </h2>
            <p className="mt-1 font-pixel text-[7px] text-neon-yellow">
              ♪ {infiniteCoins ? "∞" : coins}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenMix}
              className="rounded-sm border border-neon-magenta px-2.5 py-1.5 font-pixel text-[7px] uppercase text-neon-magenta"
            >
              Ir pro MIX
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-sm border border-neon-cyan px-3 py-1.5 font-pixel text-[8px] uppercase text-neon-cyan"
            >
              Fechar
            </button>
          </div>
        </div>

        <div className="grid shrink-0 grid-cols-3 gap-1.5">
          {(
            [
              { id: "consumables", label: `Itens (${consumables.length}/${MAX_CONSUMABLES})` },
              { id: "relics", label: `Relíquias (${ownedRelics.length})` },
              { id: "blocks", label: "Blocos" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setTab(t.id);
                setMsg(null);
              }}
              className={`rounded-sm border px-2 py-2 font-pixel text-[6px] uppercase sm:text-[7px] ${
                tab === t.id
                  ? "border-neon-yellow bg-neon-yellow/15 text-neon-yellow"
                  : "border-muted text-muted-foreground"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {msg && <p className="shrink-0 font-pixel text-[7px] text-neon-cyan">{msg}</p>}

        <div className="min-h-0 flex-1 overflow-y-auto pr-1">
          {tab === "consumables" &&
            (consumables.length === 0 ? (
              <p className="py-6 text-center font-pixel text-[7px] leading-relaxed text-muted-foreground">
                Nenhum consumível na mochila. Compre itens ativos nas Lojas ($)!
              </p>
            ) : (
              <div className="flex flex-col gap-2">
                {consumables.map((id, idx) => {
                  const def = getConsumable(id);
                  return (
                    <div
                      key={`${id}-${idx}`}
                      className="flex items-center justify-between gap-2 rounded-md border bg-background/70 p-2.5"
                      style={{ borderColor: `${def.color}66` }}
                    >
                      <div className="min-w-0">
                        <div className="font-pixel text-[8px]" style={{ color: def.color }}>
                          {def.icon} {def.name}
                        </div>
                        <div className="mt-1 font-pixel text-[6px] leading-relaxed text-muted-foreground">
                          {def.desc}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onUseConsumable(idx);
                          setMsg(`Usado: ${def.name}`);
                        }}
                        className="shrink-0 rounded-sm border px-2.5 py-1.5 font-pixel text-[7px] uppercase"
                        style={{ borderColor: def.color, color: def.color }}
                      >
                        Usar
                      </button>
                    </div>
                  );
                })}
              </div>
            ))}

          {tab === "relics" &&
            (ownedRelics.length === 0 ? (
              <p className="py-6 text-center font-pixel text-[7px] leading-relaxed text-muted-foreground">
                Nenhuma relíquia passiva ainda. Encontre passivos permanentes nas Lojas ($)!
              </p>
            ) : (
              <div className="flex flex-col gap-2">
                {ownedRelics.map((r) => {
                  const count = relics[r.id] ?? 0;
                  return (
                    <div
                      key={r.id}
                      className="rounded-md border bg-background/70 p-2.5"
                      style={{ borderColor: `${r.color}66` }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-pixel text-[8px]" style={{ color: r.color }}>
                          {r.icon} {r.name}
                        </span>
                        {count > 1 && (
                          <span className="font-pixel text-[7px] text-neon-yellow">x{count}</span>
                        )}
                      </div>
                      <p className="mt-1 font-pixel text-[6px] leading-relaxed text-muted-foreground">
                        {r.desc}
                      </p>
                    </div>
                  );
                })}
              </div>
            ))}

          {tab === "blocks" &&
            (ownedBlocks.length === 0 ? (
              <p className="py-6 text-center font-pixel text-[7px] leading-relaxed text-muted-foreground">
                {infiniteBlocks
                  ? "CM1 ativo: todos os 24 blocos estão infinitos no Channel Rack (MIX)."
                  : "Nenhum bloco reserva na mochila."}
              </p>
            ) : (
              <div className="flex flex-col gap-2">
                {ownedBlocks.map(({ track, variant, rare, count }) => {
                  const tag = blockTag(variant, rare);
                  const val = recycleValue(variant, rare);
                  return (
                    <div
                      key={`${track.id}-${variant}-${rare ? 1 : 0}`}
                      className="flex items-center justify-between gap-2 rounded-md border bg-background/70 p-2"
                      style={{ borderColor: rare ? "#ffffff66" : `${track.color}55` }}
                    >
                      <div className="min-w-0">
                        <div className="font-pixel text-[8px]" style={{ color: track.color }}>
                          {track.short} {tag} <span className="text-muted-foreground">x{count}</span>
                        </div>
                        <div className="mt-0.5 truncate font-pixel text-[6px] text-muted-foreground">
                          {VARIANTS[track.id][variant]}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onRecycleBlock(track.id, variant, rare);
                          setMsg(`Reciclado ${track.short} ${tag} (+${val} ♪)`);
                        }}
                        className="shrink-0 rounded-sm border border-neon-yellow/70 px-2 py-1 font-pixel text-[6px] uppercase text-neon-yellow"
                      >
                        +{val} ♪
                      </button>
                    </div>
                  );
                })}
              </div>
            ))}
        </div>
      </div>
    </div>
  );
}
