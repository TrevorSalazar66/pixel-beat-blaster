import type { TrackId } from "@/lib/chiptune";
import { TRACKS, VARIANTS, getBlockCount, type BlockInventory } from "./tracks";
import { FORGE_INPUT, FORGE_PLUS_CHANCE, FORGE_VARIANT_CHANCE, forgeFee } from "./dungeon/shop";

type Props = {
  level: number;
  coins: number;
  inventory: BlockInventory;
  message: string | null;
  onForge: (track: TrackId) => void;
  onClose: () => void;
  infiniteCoins?: boolean;
  infiniteBlocks?: boolean;
};

export function ForgeModal({
  level,
  coins,
  inventory,
  message,
  onForge,
  onClose,
  infiniteCoins = false,
  infiniteBlocks = false,
}: Props) {
  const fee = forgeFee(level);
  const pct = Math.round(FORGE_VARIANT_CHANCE * 100);
  const plusPct = Math.round(FORGE_PLUS_CHANCE * 100);

  return (
    <div className="safe-mobile-shell absolute inset-0 z-40 flex flex-col gap-3 overflow-y-auto bg-background/97 p-3 backdrop-blur-sm sm:p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-pixel text-xs uppercase text-neon-yellow drop-shadow-[0_0_12px_rgba(255,226,61,0.6)]">
          ⚒ Forja de Blocos
        </h2>
        <button
          type="button"
          onClick={onClose}
          className="rounded-sm border border-neon-cyan px-3 py-1.5 font-pixel text-[8px] uppercase text-neon-cyan hover:bg-neon-cyan/20"
        >
          Fechar
        </button>
      </div>

      <p className="font-pixel text-[7px] leading-relaxed text-muted-foreground">
        Junte {FORGE_INPUT} blocos A iguais + taxa de {fee} ♪ (andar B{level}). Pode gerar variação{" "}
        B ({pct}%), C ({pct}%) ou uma versão rara Plus (+) ({plusPct}%)!
      </p>

      <div className="grid gap-2 sm:grid-cols-2">
        {TRACKS.map((track) => {
          const haveA = getBlockCount(inventory, track.id, 0, false);
          const haveB = getBlockCount(inventory, track.id, 1, false);
          const haveC = getBlockCount(inventory, track.id, 2, false);
          const havePlus =
            getBlockCount(inventory, track.id, 0, true) +
            getBlockCount(inventory, track.id, 1, true) +
            getBlockCount(inventory, track.id, 2, true);
          const can = (infiniteBlocks || haveA >= FORGE_INPUT) && (infiniteCoins || coins >= fee);
          return (
            <button
              key={track.id}
              type="button"
              disabled={!can}
              onClick={() => onForge(track.id)}
              className="flex flex-col items-start gap-1 rounded-md border p-3 text-left font-pixel text-[8px] uppercase disabled:opacity-35"
              style={{
                borderColor: track.color,
                color: track.color,
                boxShadow: can ? `0 0 14px ${track.color}55` : "none",
              }}
            >
              <span>{track.short}</span>
              <span className="text-muted-foreground">
                A {infiniteBlocks ? "∞" : `x${haveA}`} · B {infiniteBlocks ? "∞" : `x${haveB}`} · C{" "}
                {infiniteBlocks ? "∞" : `x${haveC}`} · + {infiniteBlocks ? "∞" : `x${havePlus}`}
              </span>
              <span className="text-neon-yellow">
                forjar · {FORGE_INPUT} blocos A + {fee} ♪
              </span>
              <span className="text-muted-foreground">
                {VARIANTS[track.id][1]} / {VARIANTS[track.id][2]}
              </span>
            </button>
          );
        })}
      </div>

      <div className="font-pixel text-[8px] text-neon-yellow">
        ♪ {infiniteCoins ? "∞" : coins}
      </div>
      {message && <div className="font-pixel text-[8px] text-neon-cyan">{message}</div>}
    </div>
  );
}
