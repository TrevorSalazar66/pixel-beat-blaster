import { STEPS, TRACKS, blockTag, type Pattern } from "./tracks";

type Props = {
  pattern: Pattern;
  currentStep: number;
  bpm: number;
  compact?: boolean;
  reversed?: boolean;
  muted?: boolean;
};

/** Compact real-time quick-view of the 16-step loop with a sliding playhead. */
export function Sequencer({
  pattern,
  currentStep,
  bpm,
  compact = false,
  reversed = false,
  muted = false,
}: Props) {
  return (
    <div
      className={`pointer-events-none absolute inset-x-0 bottom-0 z-20 flex items-end gap-2 bg-gradient-to-t from-background/95 to-transparent ${
        compact ? "px-2.5 pb-1 pt-2" : "gap-3 px-3 pb-2 pt-5"
      }`}
    >
      <div
        className={`shrink-0 font-pixel uppercase leading-tight ${
          muted ? "text-neon-red" : reversed ? "text-neon-magenta" : "text-neon-cyan"
        } ${compact ? "text-[6px]" : "text-[7px] leading-relaxed"}`}
      >
        {muted ? "MUTE" : reversed ? "◄ REV" : "RACK"}
        <div className="text-muted-foreground">{bpm} BPM</div>
      </div>
      <div className={`relative flex-1 ${muted ? "opacity-40" : ""}`}>
        <div className={`flex flex-col ${compact ? "gap-[2px]" : "gap-[3px]"}`}>
          {TRACKS.map((track, t) => (
            <div
              key={track.id}
              className={`grid grid-cols-16 ${compact ? "gap-[2px]" : "gap-[3px]"}`}
            >
              {Array.from({ length: STEPS }).map((_, s) => {
                const cell = pattern[t]?.[s] ?? null;
                const active = currentStep === s;
                return (
                  <div
                    key={s}
                    className={`flex items-center justify-center overflow-hidden rounded-[1px] border font-pixel text-[5px] leading-none text-background ${
                      compact ? "h-1.5" : "h-2"
                    }`}
                    style={{
                      borderColor: `${track.color}44`,
                      background: cell
                        ? cell.rare
                          ? "#ffffff"
                          : track.color
                        : active
                          ? `${track.color}33`
                          : "transparent",
                      boxShadow: cell && active ? `0 0 10px ${track.color}` : "none",
                      opacity: cell ? 1 : 0.6,
                    }}
                  >
                    {cell ? blockTag(cell.variant, cell.rare) : ""}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
        {currentStep >= 0 && (
          <div
            className={`pointer-events-none absolute inset-y-0 w-[2px] transition-all duration-75 ${
              reversed
                ? "bg-neon-magenta/90 shadow-neon-magenta"
                : "bg-neon-cyan/80 shadow-neon-cyan"
            }`}
            style={{ left: `calc(${(currentStep + 0.5) / STEPS} * 100%)` }}
          />
        )}
      </div>
    </div>
  );
}
