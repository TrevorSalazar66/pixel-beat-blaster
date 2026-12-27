import { MAX_CONSUMABLES, rerollPrice, type ShopOffer } from "./dungeon/items";

type Props = {
  level: number;
  coins: number;
  consumablesCount: number;
  offers: ShopOffer[];
  rerolls: number;
  message: string | null;
  infiniteCoins?: boolean;
  onBuy: (offerUid: string) => void;
  onReroll: () => void;
  onClose: () => void;
};

export function ShopModal({
  level,
  coins,
  consumablesCount,
  offers,
  rerolls,
  message,
  infiniteCoins = false,
  onBuy,
  onReroll,
  onClose,
}: Props) {
  const rrCost = rerollPrice(level, rerolls);
  const canReroll = infiniteCoins || coins >= rrCost;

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
            <button
              type="button"
              disabled={!canReroll}
              onClick={onReroll}
              className="rounded-sm border border-neon-purple px-2.5 py-1.5 font-pixel text-[7px] uppercase text-neon-purple disabled:opacity-35"
            >
              Re-roll ({rrCost} ♪)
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

        {message && <p className="shrink-0 font-pixel text-[7px] text-neon-cyan">{message}</p>}

        <div className="min-h-0 flex-1 overflow-y-auto pr-1">
          <div className="flex flex-col gap-2">
            {offers.map((o) => {
              const bagFull = o.kind === "consumable" && consumablesCount >= MAX_CONSUMABLES;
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
                    <div className="flex items-center gap-1.5 font-pixel text-[8px]" style={{ color: o.color }}>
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
        </div>
      </div>
    </div>
  );
}
