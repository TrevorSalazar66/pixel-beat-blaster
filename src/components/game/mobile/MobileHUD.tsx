import { useRef } from "react";
import { Minimap } from "../Minimap";
import type { Floor } from "../dungeon/generate";
import { anchorStyle, type HUDElementId, type Orientation } from "./types";
import { useHudLayout } from "@/hooks/useHudLayout";

type Props = {
  hp: number;
  maxHp: number;
  ghostHp?: number;
  coins: number;
  floor: Floor;
  roomId: string;
  orientation: Orientation;
  editing: boolean;
  paused?: boolean;
  isFullscreen?: boolean;
  onMix: () => void;
  onInventory: () => void;
  onPause: () => void;
  onConfig: () => void;
  onOpenMap: () => void;
  onToggleFullscreen: () => void;
  layout: ReturnType<typeof useHudLayout>;
  revealMap?: boolean;
  infiniteCoins?: boolean;
};

export function MobileHUD({
  hp,
  maxHp,
  ghostHp = 0,
  coins,
  floor,
  roomId,
  orientation,
  editing,
  paused = false,
  isFullscreen = false,
  onMix,
  onInventory,
  onPause,
  onConfig,
  onOpenMap,
  onToggleFullscreen,
  layout,
  revealMap = false,
  infiniteCoins = false,
}: Props) {
  const landscape = orientation === "LANDSCAPE";

  return (
    <div className="pointer-events-none absolute inset-0 z-30">
      {editing && (
        <>
          <div className="absolute bottom-0 left-0 h-[36%] w-[30%] rounded-tr-2xl border-2 border-dashed border-neon-cyan/40 bg-neon-cyan/5" />
          <div className="absolute bottom-0 right-0 h-[36%] w-[30%] rounded-tl-2xl border-2 border-dashed border-neon-magenta/40 bg-neon-magenta/5" />
        </>
      )}

      {/* Bloco direito: pilha vertical de botões à esquerda do minimapa + minimapa clicável */}
      <Draggable id="minimap" editing={editing} layout={layout}>
        <div
          className={`flex items-start gap-2 ${landscape ? "origin-top-right scale-90" : ""}`}
        >
          <div className="flex flex-col gap-1">
            <MenuButton label="⚙" color="#b14dff" onClick={onConfig} editing={editing} />
            <MenuButton label="MIX" color="#2ec8ff" onClick={onMix} editing={editing} />
            <MenuButton label="INV" color="#ffe23d" onClick={onInventory} editing={editing} />
            <MenuButton
              label={paused ? "▶" : "❚❚"}
              color="#ff3df0"
              onClick={onPause}
              editing={editing}
            />
            <MenuButton
              label={isFullscreen ? "✕⛶" : "⛶"}
              color="#3dff9e"
              onClick={onToggleFullscreen}
              editing={editing}
            />
          </div>

          <button
            type="button"
            aria-label="Abrir mapa completo"
            onClick={editing ? undefined : onOpenMap}
            className="flex items-center gap-1.5 rounded-md border border-neon-cyan/50 bg-background/65 p-1 text-left backdrop-blur-sm active:scale-95"
          >
            <Minimap floor={floor} currentId={roomId} revealMap={revealMap} />
            <span className="shrink-0 pr-0.5 font-pixel text-[7px] uppercase text-neon-cyan">
              B{floor.level}
            </span>
          </button>
        </div>
      </Draggable>

      {/* Stats: quadrados de vida estilo Zelda + moedas abaixo */}
      <Draggable id="stats" editing={editing} layout={layout}>
        <div className="flex flex-col gap-1.5 rounded-md border border-neon-magenta/45 bg-background/65 px-2.5 py-2 backdrop-blur-sm">
          <div className="flex max-w-[118px] flex-wrap gap-1">
            {Array.from({ length: maxHp }).map((_, i) => (
              <div
                key={i}
                className="h-3 w-3 rounded-[2px] transition-all duration-150"
                style={{
                  background: i < hp ? "#ff2e5b" : "transparent",
                  border: "1px solid #ff2e5b88",
                  boxShadow: i < hp ? "0 0 8px #ff2e5b" : "none",
                }}
              />
            ))}
            {Array.from({ length: ghostHp }).map((_, i) => (
              <div
                key={`g-${i}`}
                className="h-3 w-3 rounded-[2px] transition-all duration-100"
                style={{
                  background: "#2ec8ff",
                  border: "1px solid #8ad8ff",
                  boxShadow: "0 0 8px #2ec8ff",
                }}
              />
            ))}
          </div>
          <div className="flex items-center gap-1 whitespace-nowrap font-pixel text-[9px] text-[#ffe23d] drop-shadow-[0_0_6px_rgba(255,226,61,0.6)]">
            <span>♪</span>
            <span>{infiniteCoins ? "∞" : coins}</span>
          </div>
        </div>
      </Draggable>
    </div>
  );
}

function MenuButton({
  label,
  color,
  onClick,
  editing,
}: {
  label: string;
  color: string;
  onClick: () => void;
  editing: boolean;
}) {
  return (
    <button
      type="button"
      onClick={editing ? undefined : onClick}
      className="flex h-6 min-w-11 items-center justify-center rounded-full border bg-background/80 px-2 font-pixel text-[7px] uppercase backdrop-blur-sm active:scale-95"
      style={{ borderColor: color, color, boxShadow: `0 0 10px ${color}44` }}
    >
      {label}
    </button>
  );
}

function Draggable({
  id,
  editing,
  layout,
  children,
}: {
  id: HUDElementId;
  editing: boolean;
  layout: ReturnType<typeof useHudLayout>;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const pos = layout.layout[id];
  const style = anchorStyle(pos);

  const onPointerDown = (e: React.PointerEvent) => {
    if (!editing) return;
    e.preventDefault();
    e.stopPropagation();
    const parent = ref.current?.offsetParent as HTMLElement | null;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    const el = ref.current!;
    el.setPointerCapture(e.pointerId);
    const box = el.getBoundingClientRect();
    const grabX = e.clientX - box.left;
    const grabY = e.clientY - box.top;
    const move = (ev: PointerEvent) => {
      layout.move(
        id,
        ((ev.clientX - grabX - rect.left) / rect.width) * 100,
        ((ev.clientY - grabY - rect.top) / rect.height) * 100,
      );
    };
    const up = () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
  };

  return (
    <div
      ref={ref}
      onPointerDown={onPointerDown}
      className={`pointer-events-auto absolute max-w-[46%] touch-none ${
        editing ? "cursor-move rounded-md outline-dashed outline-2 outline-neon-magenta/80" : ""
      }`}
      style={style}
    >
      {children}
    </div>
  );
}
