import { useEffect, useState } from "react";
import {
  fetchPlayerProfile,
  fetchRankings,
  logoutAccount,
  searchCommunity,
  type PlayerProfile,
  type RankingCategory,
  type RankingEntry,
} from "@/lib/api";
import { ALL_BLOCK_SPECS, TRACKS, blockKey, blockTag } from "@/components/game/tracks";
import { PlayerProfileCard } from "./PlayerProfileCard";

type Props = {
  user: PlayerProfile;
  onUserChange: (u: PlayerProfile | null) => void;
  onPlay: () => void;
};

type HubTab = "home" | "rankings" | "community" | "profile";

const RANKING_TABS: { id: RankingCategory; label: string }[] = [
  { id: "general", label: "Geral" },
  { id: "floor", label: "Andar" },
  { id: "coins", label: "Ouro" },
  { id: "kills", label: "Inimigos" },
  { id: "blocks", label: "Blocos" },
  { id: "block", label: "Específico" },
  { id: "games", label: "Partidas" },
];

export function PortalHub({ user, onUserChange, onPlay }: Props) {
  const [tab, setTab] = useState<HubTab>("home");

  /* Rankings state */
  const [rankCat, setRankCat] = useState<RankingCategory>("general");
  const [rankBlock, setRankBlock] = useState<string>("kick:0:0");
  const [rankEntries, setRankEntries] = useState<RankingEntry[]>([]);
  const [rankLoading, setRankLoading] = useState(false);

  /* Community state */
  const [query, setQuery] = useState("");
  const [players, setPlayers] = useState<PlayerProfile[]>([]);
  const [commLoading, setCommLoading] = useState(false);
  const [inspectPlayer, setInspectPlayer] = useState<PlayerProfile | null>(null);

  useEffect(() => {
    if (tab !== "rankings") return;
    setRankLoading(true);
    fetchRankings(rankCat, rankBlock)
      .then((res) => setRankEntries(res.entries))
      .catch(() => setRankEntries([]))
      .finally(() => setRankLoading(false));
  }, [tab, rankCat, rankBlock]);

  useEffect(() => {
    if (tab !== "community") return;
    setCommLoading(true);
    const id = window.setTimeout(() => {
      searchCommunity(query)
        .then((res) => setPlayers(res.players))
        .catch(() => setPlayers([]))
        .finally(() => setCommLoading(false));
    }, 180);
    return () => clearTimeout(id);
  }, [tab, query]);

  const openPlayerByName = async (username: string) => {
    try {
      const res = await fetchPlayerProfile(username);
      setInspectPlayer(res.player);
      setTab("community");
    } catch {
      /* ignore */
    }
  };

  const handleLogout = async () => {
    await logoutAccount();
    onUserChange(null);
  };

  return (
    <div className="safe-mobile-shell flex min-h-[100dvh] w-full flex-col items-center bg-background px-3 py-4 sm:px-6 sm:py-6">
      <div className="flex w-full max-w-3xl flex-col gap-4">
        {/* Topo do Hub */}
        <header className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-neon-magenta/40 bg-panel px-4 py-3">
          <div>
            <h1 className="font-pixel text-sm text-neon-magenta drop-shadow-[0_0_12px_rgba(255,61,240,0.6)] sm:text-base">
              NEON DUNGEON
            </h1>
            <p className="mt-1 font-pixel text-[7px] text-neon-cyan">
              Jogador: <span className="text-foreground">{user.username}</span> · Geral:{" "}
              <span className="text-neon-yellow">{user.generalScore}</span>
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onPlay}
              className="rounded-sm border border-neon-cyan bg-neon-cyan/20 px-4 py-2 font-pixel text-[9px] uppercase text-neon-cyan shadow-neon-cyan hover:bg-neon-cyan/30"
            >
              ▶ Play
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-sm border border-muted px-2.5 py-2 font-pixel text-[7px] uppercase text-muted-foreground hover:border-neon-red hover:text-neon-red"
            >
              Sair
            </button>
          </div>
        </header>

        {/* Navegação principal */}
        <nav className="grid grid-cols-4 gap-2">
          {(
            [
              { id: "home", label: "Início" },
              { id: "rankings", label: "Ranking" },
              { id: "community", label: "Comunidade" },
              { id: "profile", label: "Perfil" },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id);
                if (item.id !== "community") setInspectPlayer(null);
              }}
              className={`rounded-sm border px-2 py-2.5 font-pixel text-[7px] uppercase sm:text-[8px] ${
                tab === item.id
                  ? "border-neon-magenta bg-neon-magenta/15 text-neon-magenta"
                  : "border-muted bg-panel text-muted-foreground hover:border-neon-cyan/60"
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        {/* TAB: HOME */}
        {tab === "home" && (
          <div className="flex flex-col gap-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <button
                type="button"
                onClick={onPlay}
                className="flex flex-col items-center justify-center gap-2 rounded-lg border-2 border-neon-cyan bg-neon-cyan/10 p-6 text-center shadow-neon-cyan transition-transform hover:scale-[1.01] active:scale-95"
              >
                <span className="font-pixel text-lg text-neon-cyan">▶ PLAY</span>
                <span className="font-pixel text-[7px] leading-relaxed text-muted-foreground">
                  Entrar na masmorra rítmica
                </span>
              </button>

              <button
                type="button"
                onClick={() => setTab("rankings")}
                className="flex flex-col items-center justify-center gap-2 rounded-lg border border-neon-yellow/60 bg-panel p-6 text-center hover:bg-neon-yellow/10"
              >
                <span className="font-pixel text-xs text-neon-yellow">RANKINGS</span>
                <span className="font-pixel text-[7px] leading-relaxed text-muted-foreground">
                  Geral, Andar, Ouro, Inimigos, Blocos e Partidas
                </span>
              </button>

              <button
                type="button"
                onClick={() => setTab("community")}
                className="flex flex-col items-center justify-center gap-2 rounded-lg border border-neon-purple/60 bg-panel p-6 text-center hover:bg-neon-purple/10"
              >
                <span className="font-pixel text-xs text-neon-purple">COMUNIDADE</span>
                <span className="font-pixel text-[7px] leading-relaxed text-muted-foreground">
                  Pesquisar jogadores, perfis e Discord
                </span>
              </button>
            </div>

            <div className="rounded-lg border border-muted/60 bg-panel p-4">
              <div className="mb-3 font-pixel text-[8px] uppercase text-neon-cyan">
                Seus Recordes Atuais (melhor partida)
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                <MiniStat label="Andar Máx" value={`B${user.maxFloor}`} color="#2ec8ff" />
                <MiniStat label="Ouro Máx" value={`${user.maxCoins} ♪`} color="#ffe23d" />
                <MiniStat label="Inimigos" value={`${user.maxKills}`} color="#ff2e5b" />
                <MiniStat label="Blocos" value={`${user.maxBlocksTotal}`} color="#b14dff" />
                <MiniStat label="Partidas" value={`${user.gamesPlayed}`} color="#3dff9e" />
              </div>
            </div>
          </div>
        )}

        {/* TAB: RANKINGS */}
        {tab === "rankings" && (
          <div className="flex flex-col gap-3 rounded-lg border border-neon-yellow/40 bg-panel p-4">
            <div className="flex flex-wrap gap-1.5">
              {RANKING_TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setRankCat(t.id)}
                  className={`rounded-sm border px-2.5 py-1.5 font-pixel text-[7px] uppercase ${
                    rankCat === t.id
                      ? "border-neon-yellow bg-neon-yellow/15 text-neon-yellow"
                      : "border-muted text-muted-foreground"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {rankCat === "block" && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-pixel text-[7px] uppercase text-muted-foreground">
                  Bloco:
                </span>
                <select
                  value={rankBlock}
                  onChange={(e) => setRankBlock(e.target.value)}
                  className="rounded-sm border border-neon-cyan/50 bg-background px-2.5 py-1.5 font-pixel text-[8px] text-neon-cyan outline-none"
                >
                  {TRACKS.flatMap((t) =>
                    ALL_BLOCK_SPECS.map(({ variant, rare }) => {
                      const k = blockKey(t.id, variant, rare);
                      return (
                        <option key={k} value={k}>
                          {t.short} {blockTag(variant, rare)}
                        </option>
                      );
                    }),
                  )}
                </select>
              </div>
            )}

            <p className="font-pixel text-[6px] leading-relaxed text-muted-foreground">
              Cada categoria usa apenas o valor máximo obtido em uma única partida (exceto Partidas
              Jogadas). O Ranking Geral soma todos esses recordes.
            </p>

            {rankLoading ? (
              <p className="py-6 text-center font-pixel text-[8px] text-muted-foreground">
                Carregando ranking...
              </p>
            ) : rankEntries.length === 0 ? (
              <p className="py-6 text-center font-pixel text-[8px] text-muted-foreground">
                Nenhum jogador registrado ainda.
              </p>
            ) : (
              <div className="flex flex-col gap-1.5">
                {rankEntries.map((entry, idx) => {
                  const isMe = entry.username.toLowerCase() === user.username.toLowerCase();
                  return (
                    <button
                      key={entry.username}
                      type="button"
                      onClick={() => openPlayerByName(entry.username)}
                      className={`flex items-center justify-between gap-2 rounded-sm border px-3 py-2 text-left transition-colors hover:border-neon-cyan ${
                        isMe
                          ? "border-neon-cyan/70 bg-neon-cyan/10"
                          : "border-muted/50 bg-background/60"
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="w-7 shrink-0 font-pixel text-[8px] text-neon-yellow">
                          #{idx + 1}
                        </span>
                        <span className="truncate font-pixel text-[8px] text-foreground">
                          {entry.username}
                        </span>
                      </div>
                      <span className="shrink-0 font-pixel text-[9px] text-neon-cyan">
                        {rankCat === "floor"
                          ? `B${entry.value}`
                          : rankCat === "coins"
                            ? `${entry.value} ♪`
                            : entry.value}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB: COMMUNITY */}
        {tab === "community" &&
          (inspectPlayer ? (
            <PlayerProfileCard
              player={inspectPlayer}
              isSelf={inspectPlayer.id === user.id}
              onUpdated={(u) => {
                setInspectPlayer(u);
                if (u.id === user.id) onUserChange(u);
              }}
              onBack={() => setInspectPlayer(null)}
            />
          ) : (
            <div className="flex flex-col gap-3 rounded-lg border border-neon-purple/40 bg-panel p-4">
              <div className="flex gap-2">
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Pesquisar jogador por nome..."
                  className="min-w-0 flex-1 rounded-sm border border-neon-purple/50 bg-background px-3 py-2 font-pixel text-[8px] text-foreground outline-none focus:border-neon-cyan"
                />
              </div>

              {commLoading ? (
                <p className="py-6 text-center font-pixel text-[8px] text-muted-foreground">
                  Buscando jogadores...
                </p>
              ) : players.length === 0 ? (
                <p className="py-6 text-center font-pixel text-[8px] text-muted-foreground">
                  Nenhum jogador encontrado.
                </p>
              ) : (
                <div className="flex flex-col gap-2">
                  {players.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setInspectPlayer(p)}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-muted/60 bg-background/65 px-3 py-2.5 text-left hover:border-neon-cyan"
                    >
                      <div className="min-w-0">
                        <div className="font-pixel text-[9px] text-neon-cyan">{p.username}</div>
                        <div className="mt-1 font-pixel text-[6px] text-muted-foreground">
                          Andar B{p.maxFloor} · {p.maxKills} inimigos · {p.gamesPlayed} partidas
                          {p.discord ? ` · Discord: ${p.discord}` : ""}
                        </div>
                      </div>
                      <span className="font-pixel text-[8px] text-neon-yellow">
                        Geral: {p.generalScore}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}

        {/* TAB: MY PROFILE */}
        {tab === "profile" && (
          <PlayerProfileCard
            player={user}
            isSelf
            onUpdated={(u) => onUserChange(u)}
          />
        )}
      </div>
    </div>
  );
}

function MiniStat({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-sm border border-muted/50 bg-background/60 px-2.5 py-2">
      <span className="font-pixel text-[6px] uppercase text-muted-foreground">{label}</span>
      <span className="font-pixel text-[9px]" style={{ color }}>
        {value}
      </span>
    </div>
  );
}
