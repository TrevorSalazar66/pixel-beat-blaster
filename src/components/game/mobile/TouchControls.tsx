import { useEffect, useRef, useState } from "react";
import type { Orientation, TouchInput } from "./types";

type Stick = { id: number; ox: number; oy: number; x: number; y: number };

type Props = {
  orientation: Orientation;
  input: React.MutableRefObject<TouchInput>;
  enabled: boolean;
  dashReady: boolean;
  dashProgress: number;
  onDash: () => void;
  quickItemIcon?: string | undefined;
  quickItemColor?: string | undefined;
  onQuickItem?: () => void;
};

const MAX_R = 50;

/**
 * Dual-stick ergonômico para Retrato e Paisagem:
 * Metade esquerda = movimento 360° (ciano).
 * Metade direita = mira e disparo contínuo (magenta) + 3 botões extras em arco ao redor.
 * Usa refs para multitouch simultâneo sem perda de ponteiro.
 */
export function TouchControls({
  orientation,
  input,
  enabled,
  dashReady,
  dashProgress,
  onDash,
  quickItemIcon,
  quickItemColor,
  onQuickItem,
}: Props) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const moveRef = useRef<Stick | null>(null);
  const fireRef = useRef<Stick | null>(null);
  const [moveStick, setMoveStick] = useState<Stick | null>(null);
  const [fireStick, setFireStick] = useState<Stick | null>(null);

  const portrait = orientation === "PORTRAIT";

  useEffect(() => {
    if (!enabled) {
      input.current.move = { x: 0, y: 0 };
      input.current.aimActive = false;
      moveRef.current = null;
      fireRef.current = null;
      setMoveStick(null);
      setFireStick(null);
    }
  }, [enabled, input, orientation]);

  if (!enabled) return null;

  const local = (e: React.PointerEvent) => {
    const r = rootRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height };
  };

  const onDown = (e: React.PointerEvent) => {
    const p = local(e);
    try {
      rootRef.current?.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    const isMoveZone = p.x < p.w * 0.5;
    const stick: Stick = { id: e.pointerId, ox: p.x, oy: p.y, x: p.x, y: p.y };
    if (isMoveZone && !moveRef.current) {
      moveRef.current = stick;
      setMoveStick(stick);
    } else if (!isMoveZone && !fireRef.current) {
      fireRef.current = stick;
      setFireStick(stick);
    } else if (!moveRef.current) {
      moveRef.current = stick;
      setMoveStick(stick);
    } else if (!fireRef.current) {
      fireRef.current = stick;
      setFireStick(stick);
    }
  };

  const onMove = (e: React.PointerEvent) => {
    const p = local(e);
    if (moveRef.current?.id === e.pointerId) {
      const s = { ...moveRef.current, x: p.x, y: p.y };
      moveRef.current = s;
      setMoveStick(s);
      input.current.move = vec(s);
      return;
    }
    if (fireRef.current?.id === e.pointerId) {
      const s = { ...fireRef.current, x: p.x, y: p.y };
      fireRef.current = s;
      setFireStick(s);
      const v = vec(s);
      if (v.x || v.y) {
        input.current.aim = norm(v);
        input.current.aimActive = true;
      }
    }
  };

  const onUp = (e: React.PointerEvent) => {
    if (moveRef.current?.id === e.pointerId) {
      moveRef.current = null;
      setMoveStick(null);
      input.current.move = { x: 0, y: 0 };
      return;
    }
    if (fireRef.current?.id === e.pointerId) {
      fireRef.current = null;
      setFireStick(null);
      input.current.aimActive = false;
    }
  };

  const hintBottom = portrait ? "bottom-20" : "bottom-14";
  const hintSize = portrait ? "h-24 w-24" : "h-20 w-20";
  const dashPct = Math.round(Math.max(0, Math.min(1, dashProgress)) * 100);

  return (
    <div
      ref={rootRef}
      className="absolute inset-0 z-10 touch-none select-none"
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
    >
      {/* Guias visuais discretas para os polegares quando inativos */}
      {!moveStick && (
        <div
          className={`pointer-events-none absolute left-6 ${hintBottom} flex ${hintSize} items-center justify-center rounded-full border border-dashed border-neon-cyan/25 bg-neon-cyan/[0.04]`}
        >
          <span className="font-pixel text-[6px] uppercase tracking-wider text-neon-cyan/45">
            MOVER
          </span>
        </div>
      )}
      {!fireStick && (
        <div
          className={`pointer-events-none absolute right-6 ${hintBottom} flex ${hintSize} items-center justify-center rounded-full border border-dashed border-neon-magenta/25 bg-neon-magenta/[0.04]`}
        >
          <span className="font-pixel text-[6px] uppercase tracking-wider text-neon-magenta/45">
            MIRAR
          </span>
        </div>
      )}

      {/* 3 botões extras em arco ao redor do joystick de ataque (lado direito) */}
      <div
        className={`pointer-events-none absolute ${
          portrait ? "right-4 bottom-20 h-44 w-44" : "right-4 bottom-12 h-36 w-40"
        }`}
      >
        {/* Botão 1 (Superior): DASH — recarrega 1x por loop completo do Mix */}
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            if (dashReady) onDash();
          }}
          className="pointer-events-auto absolute right-3 top-0 flex h-12 w-12 flex-col items-center justify-center rounded-full border-2 font-pixel text-[6px] uppercase transition-transform active:scale-90"
          style={{
            borderColor: dashReady ? "#2ec8ff" : "#475569",
            color: dashReady ? "#2ec8ff" : "#94a3b8",
            background: dashReady
              ? "rgba(46, 200, 255, 0.22)"
              : `conic-gradient(rgba(46, 200, 255, 0.28) ${dashPct}%, rgba(15, 23, 42, 0.75) 0%)`,
            boxShadow: dashReady ? "0 0 14px rgba(46, 200, 255, 0.55)" : "none",
          }}
          aria-label="Dash"
        >
          <span className="text-[11px] leading-none">»</span>
          <span className="mt-0.5 text-[5px]">{dashReady ? "DASH" : `${dashPct}%`}</span>
        </button>

        {/* Botão 2 (Superior-Esquerdo): Atalho rápido do 1º consumível da mochila */}
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            if (quickItemIcon && onQuickItem) onQuickItem();
          }}
          className="pointer-events-auto absolute left-4 top-8 flex h-11 w-11 flex-col items-center justify-center rounded-full border font-pixel text-[6px] uppercase transition-transform active:scale-90"
          style={{
            borderColor: quickItemIcon ? (quickItemColor ?? "#ffe23d") : "#334155",
            color: quickItemIcon ? (quickItemColor ?? "#ffe23d") : "#475569",
            background: quickItemIcon ? "rgba(15, 23, 42, 0.78)" : "rgba(15, 23, 42, 0.45)",
            boxShadow: quickItemIcon ? `0 0 10px ${quickItemColor ?? "#ffe23d"}44` : "none",
          }}
          aria-label="Usar item rápido"
        >
          <span className="text-[10px] leading-none">{quickItemIcon ?? "·"}</span>
          <span className="mt-0.5 text-[5px]">{quickItemIcon ? "ITEM" : "ALT1"}</span>
        </button>

        {/* Botão 3 (Esquerdo-Inferior): Slot extra reservado para habilidade futura */}
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
          }}
          className="pointer-events-auto absolute left-0 bottom-5 flex h-11 w-11 flex-col items-center justify-center rounded-full border border-slate-700/80 bg-slate-900/45 font-pixel text-[5px] uppercase text-slate-500"
          aria-label="Habilidade extra"
        >
          <span className="text-[9px] leading-none">◇</span>
          <span className="mt-0.5">ALT2</span>
        </button>
      </div>

      {moveStick && <StickView s={moveStick} color="0, 229, 255" />}
      {fireStick && <StickView s={fireStick} color="255, 0, 100" />}
    </div>
  );
}

function StickView({ s, color }: { s: Stick; color: string }) {
  const v = vec(s);
  return (
    <div className="pointer-events-none absolute" style={{ left: s.ox, top: s.oy }}>
      <div
        className="absolute rounded-full"
        style={{
          width: MAX_R * 2,
          height: MAX_R * 2,
          marginLeft: -MAX_R,
          marginTop: -MAX_R,
          background: `rgba(${color}, 0.12)`,
          border: `2px solid rgba(${color}, 0.45)`,
        }}
      />
      <div
        className="absolute rounded-full"
        style={{
          width: 42,
          height: 42,
          marginLeft: -21,
          marginTop: -21,
          transform: `translate(${v.x * MAX_R}px, ${v.y * MAX_R}px)`,
          background: `rgba(${color}, 0.5)`,
          boxShadow: `0 0 18px rgba(${color}, 0.7)`,
        }}
      />
    </div>
  );
}

function vec(s: Stick) {
  const dx = s.x - s.ox;
  const dy = s.y - s.oy;
  const len = Math.hypot(dx, dy);
  if (len < 7) return { x: 0, y: 0 };
  const c = Math.min(1, len / MAX_R);
  return { x: (dx / len) * c, y: (dy / len) * c };
}

function norm(v: { x: number; y: number }) {
  const l = Math.hypot(v.x, v.y) || 1;
  return { x: v.x / l, y: v.y / l };
}
