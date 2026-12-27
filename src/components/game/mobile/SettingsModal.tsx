import { useState } from "react";
import type { GameSettings } from "./types";
import { CHEAT_DEFS, findCheat, type CheatState } from "../dungeon/cheats";

type Props = {
  settings: GameSettings;
  onChange: (patch: Partial<GameSettings>) => void;
  editing: boolean;
  onToggleEditing: (v: boolean) => void;
  onResetLayout: () => void;
  onClose: () => void;
  cheats?: CheatState;
  onCheat?: (code: string) => string | void;
};

export function SettingsModal({
  settings,
  onChange,
  editing,
  onToggleEditing,
  onResetLayout,
  onClose,
  cheats = {},
  onCheat,
}: Props) {
  const [tab, setTab] = useState<"game" | "ui" | "codes">("game");
  const [codeInput, setCodeInput] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);

  const triggerCode = (raw: string) => {
    const def = findCheat(raw);
    if (!def) {
      setFeedback("Código inválido");
      return;
    }
    const customMsg = onCheat?.(def.code);
    setFeedback(
      customMsg ??
        (def.toggle
          ? `${def.code}: ${cheats[def.code] ? "desligado" : "ligado"}`
          : `${def.code} aplicado`),
    );
    setCodeInput("");
  };

  const applyCode = () => triggerCode(codeInput);

  return (
    <div className="safe-mobile-shell absolute inset-0 z-50 flex items-center justify-center bg-background/92 p-3 sm:p-4">
      <div className="flex max-h-[92dvh] w-full max-w-sm flex-col overflow-y-auto rounded-lg border border-neon-purple/60 bg-panel p-4">
        <div className="mb-4 flex gap-2">
          {(["game", "ui", "codes"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`flex-1 rounded-sm border px-2 py-2 font-pixel text-[8px] uppercase ${
                tab === t
                  ? "border-neon-cyan bg-neon-cyan/15 text-neon-cyan"
                  : "border-muted text-muted-foreground"
              }`}
            >
              {t === "game" ? "Ajustes" : t === "ui" ? "Editar UI" : "Códigos"}
            </button>
          ))}
        </div>


        {tab === "game" ? (
          <div className="flex flex-col gap-4">
            <Slider
              label={`Volume ${Math.round(settings.volume * 100)}%`}
              min={0}
              max={1}
              step={0.01}
              value={settings.volume}
              onChange={(v) => onChange({ volume: v })}
            />
            <Slider
              label={`Brilho ${settings.brightness.toFixed(2)}x`}
              min={0.5}
              max={1.5}
              step={0.05}
              value={settings.brightness}
              onChange={(v) => onChange({ brightness: v })}
            />
            <div>
              <p className="mb-2 font-pixel text-[8px] uppercase text-muted-foreground">
                Velocidade do jogo
              </p>
              <div className="flex gap-2">
                {[0.8, 1, 1.2].map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => onChange({ gameSpeed: s })}
                    className={`flex-1 rounded-sm border px-2 py-2 font-pixel text-[8px] ${
                      settings.gameSpeed === s
                        ? "border-neon-yellow bg-neon-yellow/15 text-neon-yellow"
                        : "border-muted text-muted-foreground"
                    }`}
                  >
                    {s.toFixed(1)}x
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : tab === "ui" ? (
          <div className="flex flex-col gap-3">
            <p className="font-pixel text-[8px] leading-relaxed text-muted-foreground">
              Ative o modo de edição e arraste minimapa, atributos e botões livremente. As posições
              ficam salvas neste dispositivo.
            </p>
            <button
              type="button"
              onClick={() => onToggleEditing(!editing)}
              className={`rounded-sm border px-3 py-2 font-pixel text-[9px] uppercase ${
                editing
                  ? "border-neon-red bg-neon-red/15 text-neon-red"
                  : "border-neon-magenta bg-neon-magenta/15 text-neon-magenta"
              }`}
            >
              {editing ? "Concluir edição" : "Editar layout UI"}
            </button>
            <button
              type="button"
              onClick={onResetLayout}
              className="rounded-sm border border-muted px-3 py-2 font-pixel text-[9px] uppercase text-muted-foreground"
            >
              Restaurar padrão
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <p className="font-pixel text-[8px] leading-relaxed text-muted-foreground">
              Digite um código mestre e toque em aplicar.
            </p>
            <div className="flex gap-2">
              <input
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") applyCode();
                }}
                placeholder="CM1"
                className="min-w-0 flex-1 rounded-sm border border-neon-cyan/50 bg-background px-2 py-2 font-pixel text-[9px] uppercase text-neon-cyan outline-none"
              />
              <button
                type="button"
                onClick={applyCode}
                className="rounded-sm border border-neon-yellow bg-neon-yellow/15 px-3 py-2 font-pixel text-[9px] uppercase text-neon-yellow"
              >
                Aplicar
              </button>
            </div>
            {feedback && (
              <p className="font-pixel text-[8px] uppercase text-neon-magenta">{feedback}</p>
            )}
            <div className="max-h-52 overflow-y-auto pr-1">
              {CHEAT_DEFS.map((d) => {
                const on = !!cheats[d.code];
                return (
                  <button
                    key={d.code}
                    type="button"
                    onClick={() => triggerCode(d.code)}
                    className="flex w-full items-center justify-between gap-2 border-b border-muted/40 py-1.5 text-left hover:bg-neon-cyan/10"
                  >
                    <span className="font-pixel text-[8px] uppercase text-neon-cyan">{d.code}</span>
                    <span className="flex-1 font-pixel text-[7px] leading-relaxed text-muted-foreground">
                      {d.label}
                    </span>
                    <span
                      className={`font-pixel text-[7px] uppercase ${
                        !d.toggle
                          ? "text-muted-foreground"
                          : on
                            ? "text-neon-cyan"
                            : "text-neon-red"
                      }`}
                    >
                      {!d.toggle ? "ação" : on ? "ligado" : "desligado"}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}


        <button
          type="button"
          onClick={onClose}
          className="mt-5 w-full rounded-sm border border-neon-cyan px-3 py-2 font-pixel text-[9px] uppercase text-neon-cyan"
        >
          Fechar
        </button>
      </div>
    </div>
  );
}

function Slider({
  label,
  value,
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
}) {
  return (
    <label className="block">
      <span className="mb-2 block font-pixel text-[8px] uppercase text-muted-foreground">
        {label}
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-[#2ec8ff]"
      />
    </label>
  );
}
