export interface PlayerProfile {
  id: string;
  username: string;
  discord: string;
  tags: string[];
  gamesPlayed: number;
  maxCoins: number;
  maxKills: number;
  maxFloor: number;
  maxBlocksTotal: number;
  maxBlocks: Record<string, number>;
  generalScore: number;
  createdAt: string;
}

export type RankingCategory =
  | "general"
  | "floor"
  | "coins"
  | "kills"
  | "blocks"
  | "block"
  | "games";

export interface RankingEntry {
  username: string;
  discord: string;
  tags: string[];
  value: number;
  generalScore: number;
  maxFloor: number;
  maxCoins: number;
  maxKills: number;
  maxBlocksTotal: number;
  gamesPlayed: number;
}

export interface RunSubmission {
  coins: number;
  kills: number;
  floor: number;
  blocksTotal: number;
  blocksByKey: Record<string, number>;
  cheated: boolean;
}

const TOKEN_KEY = "neon_dungeon_auth_token";

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* ignore */
  }
}

async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    "content-type": "application/json",
    ...(init.headers as Record<string, string> | undefined),
  };
  if (token) headers["authorization"] = `Bearer ${token}`;

  const res = await fetch(`/api/${path}`, { ...init, headers });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error ?? `Erro HTTP ${res.status}`);
  }
  return data;
}

export async function registerAccount(username: string, password: string, discord = "") {
  const data = await apiFetch<{ token: string; user: PlayerProfile }>("auth/register", {
    method: "POST",
    body: JSON.stringify({ username, password, discord }),
  });
  setStoredToken(data.token);
  return data.user;
}

export async function loginAccount(username: string, password: string) {
  const data = await apiFetch<{ token: string; user: PlayerProfile }>("auth/login", {
    method: "POST",
    body: JSON.stringify({ username, password }),
  });
  setStoredToken(data.token);
  return data.user;
}

export async function logoutAccount() {
  try {
    await apiFetch("auth/logout", { method: "POST" });
  } catch {
    /* ignore */
  }
  setStoredToken(null);
}

export async function fetchMe(): Promise<PlayerProfile | null> {
  if (!getStoredToken()) return null;
  try {
    const data = await apiFetch<{ user: PlayerProfile }>("auth/me");
    return data.user;
  } catch {
    setStoredToken(null);
    return null;
  }
}

export async function updateDiscord(discord: string): Promise<PlayerProfile> {
  const data = await apiFetch<{ user: PlayerProfile }>("profile", {
    method: "PATCH",
    body: JSON.stringify({ discord }),
  });
  return data.user;
}

export async function submitRun(run: RunSubmission): Promise<{
  recorded: boolean;
  reason?: string;
  user: PlayerProfile;
}> {
  return apiFetch("runs", {
    method: "POST",
    body: JSON.stringify(run),
  });
}

export async function fetchRankings(category: RankingCategory, blockKey = "kick:0:0") {
  const params = new URLSearchParams({ category });
  if (category === "block") params.set("blockKey", blockKey);
  return apiFetch<{ category: RankingCategory; blockKey: string; entries: RankingEntry[] }>(
    `rankings?${params.toString()}`,
  );
}

export async function searchCommunity(q: string) {
  const params = new URLSearchParams();
  if (q.trim()) params.set("q", q.trim());
  return apiFetch<{ players: PlayerProfile[] }>(`community?${params.toString()}`);
}

export async function fetchPlayerProfile(username: string) {
  return apiFetch<{ player: PlayerProfile }>(`community/${encodeURIComponent(username)}`);
}
