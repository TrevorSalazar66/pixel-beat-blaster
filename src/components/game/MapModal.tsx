import { GRID, type Floor } from "./dungeon/generate";
import type { CheatState } from "./dungeon/cheats";

type Props = {
  floor: Floor;
  currentId: string;
  hp: number;
  maxHp: number;
  coins: number;
  kills: number;
  bpm: number;
  notesCount: number;
  revealMap?: boolean;
  infiniteCoins?: boolean;
  cheats?: CheatState;
  onClose: () => void;
};

export function MapModal({
  floor,
  currentId,
  hp,
  maxHp,
  coins,
  kills,
  bpm,
  notesCount,
  revealMap = false,
  infiniteCoins = false,
  cheats = {},
  onClose,
}: Props) {
  const cells = Array.from({ length: GRID * GRID }, (_, i) => ({
    x: i % GRID,
    y: Math.floor(i / GRID),
  }));

  const allRooms = Object.values(floor.rooms).filter((r) => !r.secretHidden || revealMap);
  const visitedCount = allRooms.filter((r) => r.state !== "UNVISITED").length;
  const clearedCount = allRooms.filter((r) => r.state === "CLEARED").length;
  const activeCheats = Object.entries(cheats)
    .filter(([, on]) => on)
    .map(([code]) => code);

  return (
    <div className="safe-mobile-shell absolute inset-0 z-50 flex items-center justify-center bg-background/95 p-3 backdrop-blur-sm sm:p-4">
      <div className="flex max-h-[92dvh] w-full max-w-md flex-col gap-3 overflow-y-auto rounded-lg border border-neon-cyan/60 bg-panel p-4 shadow-neon-cyan">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-pixel text-xs uppercase text-neon-cyan drop-shadow-[0_0_10px_rgba(46,200,255,0.6)]">
              Mapa · Andar B{floor.level}
            </h2>
            <p className="mt-1 font-pixel text-[7px] uppercase text-muted-foreground">
              {floor.portalTier === "BIGBOSS"
                ? "BIG BOSS · Jogo pausado"
                : floor.portalTier === "BOSS"
                  ? "BOSS · Jogo pausado"
                  : "Semi-Boss · Jogo pausado"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-sm border border-neon-cyan px-3 py-1.5 font-pixel text-[8px] uppercase text-neon-cyan hover:bg-neon-cyan/20"
          >
            Fechar
          </button>
        </div>

        {/* Grade ampliada do andar */}
        <div className="flex flex-col items-center rounded-md border border-neon-cyan/30 bg-background/80 p-3">
          <div className="grid grid-cols-5 gap-2">
            {cells.map(({ x, y }) => {
              const room = floor.rooms[`${x},${y}`];
              const active = room?.id === currentId;
              const visited = !!room && room.state !== "UNVISITED";
              const cleared = !!room && room.state === "CLEARED";
              const hiddenSecret = !!room?.secretHidden && !revealMap;
              const known = !hiddenSecret && ((!!room && revealMap) || visited || active);

              const icon = !known
                ? ""
                : room?.type === "SHOP"
                  ? "$"
                  : room?.type === "FORGE"
                    ? "⚒"
                    : room?.type === "BOSS"
                      ? "☠"
                      : room?.type === "SPAWN"
                        ? "★"
                        : room?.type === "CHALLENGE"
                          ? "⚔"
                          : room?.type === "SECRET"
                            ? "?"
                            : room?.type === "REWARD"
                              ? "✦"
                              : "";

              const hasDoor = (dir: "NORTH" | "SOUTH" | "EAST" | "WEST") =>
                known && !!room?.doors.some((d) => d.direction === dir && (!d.secret || revealMap));

              return (
                <div key={`${x},${y}`} className="relative flex h-11 w-11 items-center justify-center sm:h-12 sm:w-12">
                  {/* Conectores de portas */}
                  {hasDoor("NORTH") && (
                    <span className="absolute -top-2 left-1/2 h-2 w-1.5 -translate-x-1/2 bg-neon-cyan/50" />
                  )}
                  {hasDoor("SOUTH") && (
                    <span className="absolute -bottom-2 left-1/2 h-2 w-1.5 -translate-x-1/2 bg-neon-cyan/50" />
                  )}
                  {hasDoor("WEST") && (
                    <span className="absolute -left-2 top-1/2 h-1.5 w-2 -translate-y-1/2 bg-neon-cyan/50" />
                  )}
                  {hasDoor("EAST") && (
                    <span className="absolute -right-2 top-1/2 h-1.5 w-2 -translate-y-1/2 bg-neon-cyan/50" />
                  )}

                  <div
                    className={`flex h-full w-full items-center justify-center rounded-xs border font-pixel text-[10px] ${
                      active ? "animate-pulse" : ""
                    }`}
                    style={{
                      borderColor: !known
                        ? "transparent"
                        : active
                          ? "#2ec8ff"
                          : room?.type === "BOSS" || room?.type === "CHALLENGE"
                            ? "#ff2e5b"
                            : room?.type === "SECRET"
                              ? "#b14dff"
                              : room?.type === "SHOP" || room?.type === "FORGE"
                                ? "#ffe23d"
                              : cleared
                                ? "#2ec8ff66"
                                : "#ffffff33",
                      background: !known
                        ? "transparent"
                        : active
                          ? "#2ec8ff33"
                          : cleared
                            ? "#2ec8ff18"
                            : "#8b93a826",
                      color: active
                        ? "#2ec8ff"
                        : room?.type === "BOSS" || room?.type === "CHALLENGE"
                          ? "#ff2e5b"
                          : room?.type === "SECRET"
                            ? "#b14dff"
                            : room?.type === "SHOP" || room?.type === "FORGE"
                              ? "#ffe23d"
                            : "#cbd5e1",
                      boxShadow: active ? "0 0 14px #2ec8ff88" : "none",
                    }}
                  >
                    {icon}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-3 flex flex-wrap justify-center gap-x-3 gap-y-1 font-pixel text-[6px] uppercase text-muted-foreground">
            <span>★ Início</span>
            <span className="text-neon-yellow">$ Loja</span>
            <span className="text-neon-yellow">⚒ Forja</span>
            <span className="text-neon-red">⚔ Desafio</span>
            <span className="text-neon-purple">? Secreta</span>
            <span className="text-neon-red">☠ Boss</span>
          </div>
        </div>

        {/* Estatísticas da run */}
        <div className="grid grid-cols-2 gap-2 font-pixel text-[7px] uppercase">
          <StatBox label="Andar" value={`B${floor.level}`} color="#2ec8ff" />
          <StatBox label="Vida" value={`${hp}/${maxHp}`} color="#ff2e5b" />
          <StatBox label="Notas de ouro" value={infiniteCoins ? "∞" : `${coins} ♪`} color="#ffe23d" />
          <StatBox label="Inimigos" value={`${kills}`} color="#ff3df0" />
          <StatBox label="Salas limpas" value={`${clearedCount}/${allRooms.length}`} color="#2ec8ff" />
          <StatBox label="Exploradas" value={`${visitedCount}/${allRooms.length}`} color="#b14dff" />
          <StatBox label="Ritmo" value={`${bpm} BPM`} color="#ffe23d" />
          <StatBox label="Notas no Rack" value={`${notesCount}`} color="#b14dff" />
        </div>

        {activeCheats.length > 0 && (
          <div className="rounded-sm border border-neon-magenta/40 bg-background/60 px-2.5 py-2 font-pixel text-[6px] uppercase leading-relaxed text-neon-magenta">
            Códigos ativos: {activeCheats.join(" · ")}
          </div>
        )}
      </div>
    </div>
  );
}

function StatBox({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-sm border border-muted/60 bg-background/70 px-2.5 py-2">
      <span className="text-[6px] text-muted-foreground">{label}</span>
      <span className="text-[9px]" style={{ color }}>
        {value}
      </span>
    </div>
  );
}
