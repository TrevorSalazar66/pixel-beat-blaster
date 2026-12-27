import { useEffect, useRef, useState } from "react";
import type { Orientation, TouchInput } from "./types";

type Stick = { id: number; ox: number; oy: number; x: number; y: number };

type Props = {
  orientation: Orientation;
  input: React.MutableRefObject<TouchInput>;
  enabled: boolean;
};

const MAX_R = 50;

/**
 * Dual-stick ergonômico para Retrato e Paisagem:
 * Metade esquerda = movimento 360° (ciano).
 * Metade direita = mira e disparo contínuo (magenta).
 * Usa refs para multitouch simultâneo sem perda de ponteiro.
 */
export function TouchControls({ orientation, input, enabled }: Props) {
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
