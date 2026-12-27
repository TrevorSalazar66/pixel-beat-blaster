import { useRef } from "react";
import { Minimap } from "../Minimap";
import type { Floor } from "../dungeon/generate";
import { anchorStyle, type HUDElementId, type Orientation } from "./types";
import { useHudLayout } from "@/hooks/useHudLayout";

type Props = {
  hp: number;
  maxHp: number;
  coins: number;
  floor: Floor;
  roomId: string;
  orientation: Orientation;
  editing: boolean;
  paused?: boolean;
  onMix: () => void;
  onPause: () => void;
  onConfig: () => void;
  layout: ReturnType<typeof useHudLayout>;
  revealMap?: boolean;
  infiniteCoins?: boolean;
};

export function MobileHUD({
  hp,
  maxHp,
  coins,
  floor,
  roomId,
  orientation,
  editing,
  paused = false,
  onMix,
  onPause,
  onConfig,
  layout,
  revealMap = false,
  infiniteCoins = false,
}: Props) {
  const landscape = orientation === "LANDSCAPE";
  const hpPct = maxHp > 0 ? Math.max(0, Math.min(100, (hp / maxHp) * 100)) : 0;

  return (
    <div className="pointer-events-none absolute inset-0 z-30">
      {editing && (
        <>
          <div className="absolute bottom-0 left-0 h-[36%] w-[30%] rounded-tr-2xl border-2 border-dashed border-neon-cyan/40 bg-neon-cyan/5" />
          <div className="absolute bottom-0 right-0 h-[36%] w-[30%] rounded-tl-2xl border-2 border-dashed border-neon-magenta/40 bg-neon-magenta/5" />
        </>
      )}
      <Draggable id="minimap" editing={editing} layout={layout}>
        <div
          className={`flex items-center gap-1.5 rounded-md border border-neon-cyan/50 bg-background/65 p-1 backdrop-blur-sm ${
            landscape ? "origin-top-right scale-90" : ""
          }`}
        >
          <Minimap floor={floor} currentId={roomId} revealMap={revealMap} />
          <span className="shrink-0 pr-0.5 font-pixel text-[7px] uppercase text-neon-cyan">
            B{floor.level}
          </span>
        </div>
      </Draggable>

      <Draggable id="stats" editing={editing} layout={layout}>
        <div className="flex items-center gap-2 rounded-md border border-neon-magenta/45 bg-background/65 px-2.5 py-1.5 backdrop-blur-sm">
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-1.5">
              <div className="h-2.5 w-20 overflow-hidden rounded-[2px] border border-neon-red/60 bg-background/80">
                <div
                  className="h-full transition-all duration-150"
                  style={{
                    width: `${hpPct}%`,
                    background: "#ff2e5b",
                    boxShadow: "0 0 8px #ff2e5b",
                  }}
                />
              </div>
              <span className="font-pixel text-[7px] text-neon-red">
                {hp}/{maxHp}
              </span>
            </div>
            <div className="font-pixel text-[7px] text-neon-yellow">
              ♪ {infiniteCoins ? "∞" : coins}
            </div>
          </div>
        </div>
      </Draggable>

      <Draggable id="btnMix" editing={editing} layout={layout}>
        <ActionButton label="RACK" color="#2ec8ff" compact={landscape} onClick={onMix} editing={editing} />
      </Draggable>
      <Draggable id="btnInventory" editing={editing} layout={layout}>
        <ActionButton
          label={paused ? "▶" : "❚❚"}
          color="#ffe23d"
          compact={landscape}
          onClick={onPause}
          editing={editing}
        />
      </Draggable>
      <Draggable id="btnConfig" editing={editing} layout={layout}>
        <ActionButton label="⚙" color="#b14dff" compact={landscape} onClick={onConfig} editing={editing} />
      </Draggable>
    </div>
  );
}

function ActionButton({
  label,
  color,
  compact = false,
  onClick,
  editing,
}: {
  label: string;
  color: string;
  compact?: boolean;
  onClick: () => void;
  editing: boolean;
}) {
  return (
    <button
      type="button"
      onClick={editing ? undefined : onClick}
      className={`min-h-9 min-w-10 rounded-full border-2 bg-background/75 font-pixel uppercase backdrop-blur-sm active:scale-95 ${
        compact ? "px-2.5 py-1.5 text-[8px]" : "px-3.5 py-2 text-[9px]"
      }`}
      style={{ borderColor: color, color, boxShadow: `0 0 12px ${color}55` }}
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
