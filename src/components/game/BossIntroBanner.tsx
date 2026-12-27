import type { PortalTier } from "./dungeon/generate";

type Props = {
  tier: PortalTier;
  name: string;
  color: string;
};

export function BossIntroBanner({ tier, name, color }: Props) {
  const accent =
    tier === "BIGBOSS" ? "#ff3df0" : tier === "BOSS" ? "#ff2e5b" : "#00e5ff";
  const secondary =
    tier === "BIGBOSS" ? "#ffe23d" : tier === "BOSS" ? "#b14dff" : "#ffe23d";
  const tierLabel =
    tier === "BIGBOSS"
      ? "★ BIG BOSS ★"
      : tier === "BOSS"
        ? "☠ BOSS"
        : "⚠ SEMI-BOSS";
  const subLabel =
    tier === "BIGBOSS"
      ? "AMEAÇA MÁXIMA DETECTADA"
      : tier === "BOSS"
        ? "GUARDIÃO DO ANDAR"
        : "GUARDIÃO DO PORTAL";

  return (
    <div className="boss-intro-backdrop absolute inset-0 z-50 flex items-center justify-center overflow-hidden bg-background/75 backdrop-blur-[2px]">
      <div
        className="boss-intro-ribbon relative flex w-[130%] flex-col items-center justify-center border-y-2 py-4 sm:py-6"
        style={{
          borderColor: accent,
          background: `linear-gradient(90deg, rgba(13,15,24,0.92) 0%, ${accent}33 28%, rgba(13,15,24,0.96) 50%, ${secondary}28 72%, rgba(13,15,24,0.92) 100%)`,
          boxShadow: `0 0 36px ${accent}88, inset 0 0 24px ${accent}44`,
        }}
      >
        {/* Linha de energia superior */}
        <div
          className="mb-2 h-[2px] w-48 opacity-80 sm:w-72"
          style={{ background: `linear-gradient(90deg, transparent, ${secondary}, transparent)` }}
        />

        <span
          className="font-pixel text-[10px] tracking-[0.22em] uppercase sm:text-xs"
          style={{
            color: secondary,
            textShadow: `0 0 12px ${secondary}`,
          }}
        >
          {tierLabel}
        </span>

        <h2
          className="mt-2 px-6 text-center font-pixel text-sm uppercase tracking-wider sm:text-xl"
          style={{
            color: color || accent,
            textShadow: `0 0 18px ${accent}, 0 0 32px ${accent}88`,
          }}
        >
          {name}
        </h2>

        <span className="mt-2 font-pixel text-[6px] tracking-[0.25em] uppercase text-foreground/80 sm:text-[7px]">
          {subLabel}
        </span>

        {/* Linha de energia inferior */}
        <div
          className="mt-2 h-[2px] w-48 opacity-80 sm:w-72"
          style={{ background: `linear-gradient(90deg, transparent, ${accent}, transparent)` }}
        />
      </div>
    </div>
  );
}
