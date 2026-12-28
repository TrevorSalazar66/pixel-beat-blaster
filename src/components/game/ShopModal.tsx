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
  CONSUMABLE_DEFS,
  MAX_CONSUMABLES,
  rerollPrice,
  sellBlockValue,
  sellConsumableValue,
  totalConsumables,
  type ConsumableId,
  type ConsumableInventory,
  type ShopOffer,
} from "./dungeon/items";

type Props = {
  level: number;
  coins: number;
  consumables: ConsumableInventory;
  blocks: BlockInventory;
  offers: ShopOffer[];
  rerolls: number;
  message: string | null;
  infiniteCoins?: boolean;
  infiniteBlocks?: boolean;
  onBuy: (offerUid: string) => void;
  onReroll: () => void;
  onSellConsumable: (id: ConsumableId) => void;
  onSellBlock: (track: TrackId, variant: Variant, rare: boolean) => void;
  onClose: () => void;
};

export function ShopModal({
  level,
  coins,
  consumables,
  blocks,
  offers,
  rerolls,
  message,
  infiniteCoins = false,
  infiniteBlocks = false,
  onBuy,
  onReroll,
  onSellConsumable,
  onSellBlock,
  onClose,
}: Props) {
  const [tab, setTab] = useState<"buy" | "sell">("buy");
  const rrCost = rerollPrice(level, rerolls);
  const canReroll = infiniteCoins || coins >= rrCost;

  const ownedConsumables = CONSUMABLE_DEFS.filter((c) => (consumables[c.id] ?? 0) > 0);
  const totalCons = totalConsumables(consumables);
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
      <div className="flex max-h-[92dvh] w-full max-w-md flex-col gap-3 overflow-hidden rounded-lg border border-[#3dff9e]/60 bg-panel p-4">
        <div className="flex shrink-0 items-center justify-between gap-2">
          <div>
            <h2 className="font-pixel text-xs uppercase text-[#3dff9e] drop-shadow-[0_0_10px_rgba(61,255,158,0.5)]">
              $ Loja · Andar B{level}
            </h2>
            <p className="mt-1 font-pixel text-[8px] text-neon-yellow">
              ♪ {infiniteCoins ? "∞" : coins}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {tab === "buy" && (
              <button
                type="button"
                disabled={!canReroll}
                onClick={onReroll}
                className="rounded-sm border border-neon-purple px-2.5 py-1.5 font-pixel text-[7px] uppercase text-neon-purple disabled:opacity-35"
              >
                Re-roll ({rrCost} ♪)
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-sm border border-neon-cyan px-3 py-1.5 font-pixel text-[8px] uppercase text-neon-cyan"
            >
              Fechar
            </button>
          </div>
        </div>

        <div className="grid shrink-0 grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => setTab("buy")}
            className={`rounded-sm border px-2 py-2 font-pixel text-[7px] uppercase ${
              tab === "buy"
                ? "border-[#3dff9e] bg-[#3dff9e]/15 text-[#3dff9e]"
                : "border-muted text-muted-foreground"
            }`}
          >
            Comprar
          </button>
          <button
            type="button"
            onClick={() => setTab("sell")}
            className={`rounded-sm border px-2 py-2 font-pixel text-[7px] uppercase ${
              tab === "sell"
                ? "border-neon-yellow bg-neon-yellow/15 text-neon-yellow"
                : "border-muted text-muted-foreground"
            }`}
          >
            Vender ({ownedConsumables.length + ownedBlocks.length})
          </button>
        </div>

        {message && <p className="shrink-0 font-pixel text-[7px] text-neon-cyan">{message}</p>}

        <div className="min-h-0 flex-1 overflow-y-auto pr-1">
          {tab === "buy" ? (
            <div className="flex flex-col gap-2">
              {offers.map((o) => {
                const bagFull = o.kind === "consumable" && totalCons >= MAX_CONSUMABLES;
                const canAfford = infiniteCoins || coins >= o.cost;
                const disabled = o.sold || !canAfford || bagFull;
                return (
                  <div
                    key={o.uid}
                    className={`flex items-center justify-between gap-3 rounded-md border bg-background/75 p-3 ${
                      o.sold ? "opacity-40" : ""
                    }`}
                    style={{ borderColor: o.sold ? "#334155" : `${o.color}77` }}
                  >
                    <div className="min-w-0">
                      <div
                        className="flex items-center gap-1.5 font-pixel text-[8px]"
                        style={{ color: o.color }}
                      >
                        <span>{o.icon}</span>
                        <span className="truncate">{o.name}</span>
                      </div>
                      <p className="mt-1 font-pixel text-[6px] leading-relaxed text-muted-foreground">
                        {o.desc}
                      </p>
                      {bagFull && !o.sold && (
                        <p className="mt-1 font-pixel text-[6px] text-neon-red">
                          Mochila de itens cheia ({MAX_CONSUMABLES}/{MAX_CONSUMABLES})
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => onBuy(o.uid)}
                      className="shrink-0 rounded-sm border px-2.5 py-2 font-pixel text-[7px] uppercase disabled:opacity-35"
                      style={{
                        borderColor: o.sold ? "#64748b" : "#ffe23d",
                        color: o.sold ? "#64748b" : "#ffe23d",
                      }}
                    >
                      {o.sold ? "Vendido" : `${o.cost} ♪`}
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <p className="font-pixel text-[6px] leading-relaxed text-muted-foreground">
                Venda itens e blocos reservas abaixo do preço de mercado para fazer notas extras.
              </p>

              {ownedConsumables.length === 0 && ownedBlocks.length === 0 && (
                <p className="py-6 text-center font-pixel text-[7px] text-muted-foreground">
                  {infiniteBlocks
                    ? "CM1 ativo: blocos infinitos não podem ser vendidos."
                    : "Você não tem itens ou blocos reservas para vender."}
                </p>
              )}

              {ownedConsumables.map((def) => {
                const count = consumables[def.id] ?? 0;
                const val = sellConsumableValue(def.id, level);
                return (
                  <div
                    key={`sell-c-${def.id}`}
                    className="flex items-center justify-between gap-2 rounded-md border bg-background/75 p-2.5"
                    style={{ borderColor: `${def.color}55` }}
                  >
                    <div className="min-w-0">
                      <div className="font-pixel text-[8px]" style={{ color: def.color }}>
                        {def.icon} {def.name}{" "}
                        <span className="text-muted-foreground">x{count}</span>
                      </div>
                      <div className="mt-0.5 font-pixel text-[6px] text-muted-foreground">
                        Consumível
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onSellConsumable(def.id)}
                      className="shrink-0 rounded-sm border border-neon-yellow/80 px-2.5 py-1.5 font-pixel text-[7px] uppercase text-neon-yellow"
                    >
                      +{val} ♪
                    </button>
                  </div>
                );
              })}

              {!infiniteBlocks &&
                ownedBlocks.map(({ track, variant, rare, count }) => {
                  const tag = blockTag(variant, rare);
                  const val = sellBlockValue(variant, rare);
                  return (
                    <div
                      key={`sell-b-${track.id}-${variant}-${rare ? 1 : 0}`}
                      className="flex items-center justify-between gap-2 rounded-md border bg-background/75 p-2"
                      style={{ borderColor: rare ? "#ffffff55" : `${track.color}55` }}
                    >
                      <div className="min-w-0">
                        <div className="font-pixel text-[8px]" style={{ color: track.color }}>
                          {track.short} {tag}{" "}
                          <span className="text-muted-foreground">x{count}</span>
                        </div>
                        <div className="mt-0.5 truncate font-pixel text-[6px] text-muted-foreground">
                          {VARIANTS[track.id][variant]}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onSellBlock(track.id, variant, rare)}
                        className="shrink-0 rounded-sm border border-neon-yellow/80 px-2.5 py-1.5 font-pixel text-[7px] uppercase text-neon-yellow"
                      >
                        +{val} ♪
                      </button>
                    </div>
                  );
                })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
