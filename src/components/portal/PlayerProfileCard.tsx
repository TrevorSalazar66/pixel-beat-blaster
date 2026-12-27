import { useState } from "react";
import { updateDiscord, type PlayerProfile } from "@/lib/api";
import { ALL_BLOCK_SPECS, TRACKS, blockKey, blockTag } from "@/components/game/tracks";

type Props = {
  player: PlayerProfile;
  isSelf?: boolean;
  onUpdated?: (user: PlayerProfile) => void;
  onBack?: () => void;
};

export function PlayerProfileCard({ player, isSelf = false, onUpdated, onBack }: Props) {
  const [discordInput, setDiscordInput] = useState(player.discord);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const saveDiscord = async () => {
    setSaving(true);
    setMsg(null);
    try {
      const updated = await updateDiscord(discordInput);
      onUpdated?.(updated);
      setMsg("Discord salvo!");
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Erro ao salvar.");
    } finally {
      setSaving(false);
    }
  };

  const copyDiscord = () => {
    if (!player.discord) return;
    void navigator.clipboard?.writeText(player.discord).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  };

  const blockEntries = TRACKS.flatMap((t) =>
    ALL_BLOCK_SPECS.map(({ variant, rare }) => {
      const key = blockKey(t.id, variant, rare);
      return {
        key,
        label: `${t.short} ${blockTag(variant, rare)}`,
        color: t.color,
        rare,
        count: player.maxBlocks[key] ?? 0,
      };
    }),
  ).filter((b) => b.count > 0);

  return (
    <div className="flex flex-col gap-4 rounded-lg border border-neon-cyan/50 bg-panel p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-pixel text-sm text-neon-cyan drop-shadow-[0_0_10px_rgba(46,200,255,0.6)]">
            {player.username}
          </h3>
          <p className="mt-1 font-pixel text-[6px] uppercase text-muted-foreground">
            Pontuação Geral: <span className="text-neon-yellow">{player.generalScore}</span>
          </p>
        </div>
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="rounded-sm border border-muted px-3 py-1.5 font-pixel text-[7px] uppercase text-muted-foreground hover:border-neon-cyan hover:text-neon-cyan"
          >
            Voltar
          </button>
        )}
      </div>

      {/* Área de Tags / Conquistas */}
      <div className="rounded-md border border-neon-purple/40 bg-background/70 p-3">
        <div className="mb-2 font-pixel text-[7px] uppercase tracking-wider text-neon-purple">
          Tags & Conquistas
        </div>
        {player.tags.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {player.tags.map((tag) => (
              <span
                key={tag}
                className="rounded-full border border-neon-magenta/60 bg-neon-magenta/15 px-2.5 py-1 font-pixel text-[6px] uppercase text-neon-magenta"
              >
                ★ {tag}
              </span>
            ))}
          </div>
        ) : (
          <p className="font-pixel text-[6px] leading-relaxed text-muted-foreground">
            Nenhuma tag de conquista desbloqueada ainda.
          </p>
        )}
      </div>

      {/* Discord para contato */}
      <div className="rounded-md border border-neon-cyan/30 bg-background/70 p-3">
        <div className="mb-2 font-pixel text-[7px] uppercase tracking-wider text-neon-cyan">
          Discord (Contato)
        </div>
        {isSelf ? (
          <div className="flex flex-col gap-2">
            <div className="flex gap-2">
              <input
                value={discordInput}
                onChange={(e) => setDiscordInput(e.target.value)}
                placeholder="ex: seu_user_discord"
                maxLength={64}
                className="min-w-0 flex-1 rounded-sm border border-neon-cyan/40 bg-background px-2.5 py-2 font-pixel text-[8px] text-foreground outline-none focus:border-neon-cyan"
              />
              <button
                type="button"
                disabled={saving}
                onClick={saveDiscord}
                className="rounded-sm border border-neon-cyan bg-neon-cyan/15 px-3 py-2 font-pixel text-[7px] uppercase text-neon-cyan disabled:opacity-40"
              >
                {saving ? "..." : "Salvar"}
              </button>
            </div>
            {msg && <span className="font-pixel text-[6px] text-neon-yellow">{msg}</span>}
          </div>
        ) : player.discord ? (
          <div className="flex items-center justify-between gap-2">
            <span className="font-pixel text-[8px] text-foreground">{player.discord}</span>
            <button
              type="button"
              onClick={copyDiscord}
              className="rounded-sm border border-neon-cyan/60 px-2 py-1 font-pixel text-[6px] uppercase text-neon-cyan"
            >
              {copied ? "Copiado!" : "Copiar"}
            </button>
          </div>
        ) : (
          <span className="font-pixel text-[7px] text-muted-foreground">Não informado</span>
        )}
      </div>

      {/* Estatísticas Recorde (Valor Máximo por Partida) */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <StatTile label="Andar Máx" value={`B${player.maxFloor}`} color="#2ec8ff" />
        <StatTile label="Ouro Máx" value={`${player.maxCoins} ♪`} color="#ffe23d" />
        <StatTile label="Inimigos Máx" value={`${player.maxKills}`} color="#ff2e5b" />
        <StatTile label="Blocos Máx" value={`${player.maxBlocksTotal}`} color="#b14dff" />
        <StatTile label="Partidas" value={`${player.gamesPlayed}`} color="#3dff9e" />
        <StatTile label="Ranking Geral" value={`${player.generalScore}`} color="#ff3df0" />
      </div>

      {/* Recordes por Bloco Específico */}
      <div className="rounded-md border border-muted/60 bg-background/60 p-3">
        <div className="mb-2 font-pixel text-[7px] uppercase tracking-wider text-muted-foreground">
          Recorde por Bloco Específico (em 1 partida)
        </div>
        {blockEntries.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {blockEntries.map((b) => (
              <span
                key={b.key}
                className="rounded-xs border px-2 py-1 font-pixel text-[6px] uppercase"
                style={{
                  borderColor: b.rare ? "#ffffff" : b.color,
                  color: b.color,
                }}
              >
                {b.label}: {b.count}
              </span>
            ))}
          </div>
        ) : (
          <p className="font-pixel text-[6px] text-muted-foreground">
            Jogue partidas sem cheats para registrar seus recordes de blocos.
          </p>
        )}
      </div>
    </div>
  );
}

function StatTile({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-sm border border-muted/50 bg-background/70 px-2.5 py-2">
      <span className="font-pixel text-[6px] uppercase text-muted-foreground">{label}</span>
      <span className="font-pixel text-[10px]" style={{ color }}>
        {value}
      </span>
    </div>
  );
}
