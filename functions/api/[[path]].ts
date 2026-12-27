interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<{ success: boolean }>;
}

interface D1Database {
  prepare(query: string): D1PreparedStatement;
}

interface Env {
  DB: D1Database;
}

interface UserRow {
  id: string;
  username: string;
  username_lower: string;
  password_hash: string;
  password_salt: string;
  discord: string;
  tags_json: string;
  games_played: number;
  max_coins: number;
  max_kills: number;
  max_floor: number;
  max_blocks_total: number;
  max_blocks_json: string;
  created_at: string;
  updated_at: string;
}

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });

const toHex = (buf: ArrayBuffer | Uint8Array) =>
  Array.from(buf instanceof Uint8Array ? buf : new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

const fromHex = (hex: string) => {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
};

async function hashPassword(password: string, saltHex: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, [
    "deriveBits",
  ]);
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: fromHex(saltHex),
      iterations: 60000,
      hash: "SHA-256",
    },
    key,
    256,
  );
  return toHex(bits);
}

function randomHex(bytes = 16): string {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return toHex(arr);
}

function safeParseJson<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function computeGeneralScore(u: {
  max_coins: number;
  max_kills: number;
  max_floor: number;
  max_blocks_total: number;
  games_played: number;
}) {
  return u.max_coins + u.max_kills + u.max_floor + u.max_blocks_total + u.games_played;
}

function serializeProfile(u: UserRow) {
  const maxBlocks = safeParseJson<Record<string, number>>(u.max_blocks_json, {});
  const tags = safeParseJson<string[]>(u.tags_json, []);
  return {
    id: u.id,
    username: u.username,
    discord: u.discord || "",
    tags,
    gamesPlayed: u.games_played,
    maxCoins: u.max_coins,
    maxKills: u.max_kills,
    maxFloor: u.max_floor,
    maxBlocksTotal: u.max_blocks_total,
    maxBlocks,
    generalScore: computeGeneralScore(u),
    createdAt: u.created_at,
  };
}

function getBearer(req: Request): string | null {
  const h = req.headers.get("authorization");
  if (!h) return null;
  const m = h.match(/^Bearer\s+([a-f0-9]+)$/i);
  return m ? m[1]! : null;
}

async function getAuthedUser(env: Env, req: Request): Promise<UserRow | null> {
  const token = getBearer(req);
  if (!token) return null;
  const now = new Date().toISOString();
  const row = await env.DB.prepare(
    `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.expires_at > ?`,
  )
    .bind(token, now)
    .first<UserRow>();
  return row ?? null;
}

async function createSession(env: Env, userId: string): Promise<string> {
  const token = randomHex(24);
  const now = new Date();
  const expires = new Date(now.getTime() + 1000 * 60 * 60 * 24 * 60); // 60 dias
  await env.DB.prepare(
    `INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)`,
  )
    .bind(token, userId, now.toISOString(), expires.toISOString())
    .run();
  return token;
}

export const onRequest = async (context: { request: Request; env: Env }) => {
  const { request, env } = context;
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api\/?/, "").replace(/\/+$/, "");
  const method = request.method.toUpperCase();

  try {
    /* ---- AUTH: REGISTER ---- */
    if (path === "auth/register" && method === "POST") {
      const body = (await request.json().catch(() => ({}))) as {
        username?: string;
        password?: string;
        discord?: string;
      };
      const username = (body.username ?? "").trim();
      const password = body.password ?? "";
      const discord = (body.discord ?? "").trim().slice(0, 64);

      if (!/^[a-zA-Z0-9_-]{3,20}$/.test(username)) {
        return json(
          { error: "Nome de usuário deve ter 3 a 20 caracteres (letras, números, _ ou -)." },
          400,
        );
      }
      if (password.length < 4 || password.length > 72) {
        return json({ error: "A senha deve ter entre 4 e 72 caracteres." }, 400);
      }

      const lower = username.toLowerCase();
      const existing = await env.DB.prepare(`SELECT id FROM users WHERE username_lower = ?`)
        .bind(lower)
        .first();
      if (existing) {
        return json({ error: "Este nome de usuário já está em uso." }, 409);
      }

      const id = crypto.randomUUID();
      const salt = randomHex(16);
      const hash = await hashPassword(password, salt);
      const now = new Date().toISOString();

      await env.DB.prepare(
        `INSERT INTO users (id, username, username_lower, password_hash, password_salt, discord, tags_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, '[]', ?, ?)`,
      )
        .bind(id, username, lower, hash, salt, discord, now, now)
        .run();

      const token = await createSession(env, id);
      const user = await env.DB.prepare(`SELECT * FROM users WHERE id = ?`).bind(id).first<UserRow>();
      return json({ token, user: user ? serializeProfile(user) : null }, 201);
    }

    /* ---- AUTH: LOGIN ---- */
    if (path === "auth/login" && method === "POST") {
      const body = (await request.json().catch(() => ({}))) as {
        username?: string;
        password?: string;
      };
      const username = (body.username ?? "").trim();
      const password = body.password ?? "";
      if (!username || !password) {
        return json({ error: "Informe usuário e senha." }, 400);
      }
      const user = await env.DB.prepare(`SELECT * FROM users WHERE username_lower = ?`)
        .bind(username.toLowerCase())
        .first<UserRow>();
      if (!user) {
        return json({ error: "Usuário ou senha incorretos." }, 401);
      }
      const hash = await hashPassword(password, user.password_salt);
      if (hash !== user.password_hash) {
        return json({ error: "Usuário ou senha incorretos." }, 401);
      }
      const token = await createSession(env, user.id);
      return json({ token, user: serializeProfile(user) });
    }

    /* ---- AUTH: LOGOUT ---- */
    if (path === "auth/logout" && method === "POST") {
      const token = getBearer(request);
      if (token) {
        await env.DB.prepare(`DELETE FROM sessions WHERE token = ?`).bind(token).run();
      }
      return json({ ok: true });
    }

    /* ---- AUTH: ME ---- */
    if (path === "auth/me" && method === "GET") {
      const user = await getAuthedUser(env, request);
      if (!user) return json({ error: "Não autenticado." }, 401);
      return json({ user: serializeProfile(user) });
    }

    /* ---- PROFILE: UPDATE DISCORD ---- */
    if (path === "profile" && method === "PATCH") {
      const user = await getAuthedUser(env, request);
      if (!user) return json({ error: "Não autenticado." }, 401);
      const body = (await request.json().catch(() => ({}))) as { discord?: string };
      const discord = (body.discord ?? "").trim().slice(0, 64);
      const now = new Date().toISOString();
      await env.DB.prepare(`UPDATE users SET discord = ?, updated_at = ? WHERE id = ?`)
        .bind(discord, now, user.id)
        .run();
      const updated = await env.DB.prepare(`SELECT * FROM users WHERE id = ?`)
        .bind(user.id)
        .first<UserRow>();
      return json({ user: updated ? serializeProfile(updated) : null });
    }

    /* ---- RUNS: RECORD FINISHED RUN (MAX PER STAT, +1 GAMES PLAYED) ---- */
    if (path === "runs" && method === "POST") {
      const user = await getAuthedUser(env, request);
      if (!user) return json({ error: "Não autenticado." }, 401);
      const body = (await request.json().catch(() => ({}))) as {
        coins?: number;
        kills?: number;
        floor?: number;
        blocksTotal?: number;
        blocksByKey?: Record<string, number>;
        cheated?: boolean;
      };

      if (body.cheated) {
        return json({ recorded: false, reason: "cheated", user: serializeProfile(user) });
      }

      const runCoins = Math.max(0, Math.floor(Number(body.coins) || 0));
      const runKills = Math.max(0, Math.floor(Number(body.kills) || 0));
      const runFloor = Math.max(1, Math.floor(Number(body.floor) || 1));
      const runBlocksTotal = Math.max(0, Math.floor(Number(body.blocksTotal) || 0));

      const prevBlocks = safeParseJson<Record<string, number>>(user.max_blocks_json, {});
      const incoming = body.blocksByKey && typeof body.blocksByKey === "object" ? body.blocksByKey : {};
      const nextBlocks: Record<string, number> = { ...prevBlocks };
      for (const [k, v] of Object.entries(incoming)) {
        if (!/^(kick|snare|hat|synth):[012]:[01]$/.test(k)) continue;
        const val = Math.max(0, Math.floor(Number(v) || 0));
        if (val > (nextBlocks[k] ?? 0)) nextBlocks[k] = val;
      }

      const nextGames = user.games_played + 1;
      const nextCoins = Math.max(user.max_coins, runCoins);
      const nextKills = Math.max(user.max_kills, runKills);
      const nextFloor = Math.max(user.max_floor, runFloor);
      const nextBlocksTotal = Math.max(user.max_blocks_total, runBlocksTotal);
      const now = new Date().toISOString();

      await env.DB.prepare(
        `UPDATE users
         SET games_played = ?, max_coins = ?, max_kills = ?, max_floor = ?, max_blocks_total = ?, max_blocks_json = ?, updated_at = ?
         WHERE id = ?`,
      )
        .bind(
          nextGames,
          nextCoins,
          nextKills,
          nextFloor,
          nextBlocksTotal,
          JSON.stringify(nextBlocks),
          now,
          user.id,
        )
        .run();

      const updated = await env.DB.prepare(`SELECT * FROM users WHERE id = ?`)
        .bind(user.id)
        .first<UserRow>();
      return json({ recorded: true, user: updated ? serializeProfile(updated) : null });
    }

    /* ---- RANKINGS ---- */
    if (path === "rankings" && method === "GET") {
      const category = url.searchParams.get("category") ?? "general";
      const blockKey = url.searchParams.get("blockKey") ?? "kick:0:0";

      const { results } = await env.DB.prepare(
        `SELECT id, username, discord, tags_json, games_played, max_coins, max_kills, max_floor, max_blocks_total, max_blocks_json, created_at
         FROM users
         LIMIT 500`,
      ).all<UserRow>();

      const items = results.map((u) => {
        const p = serializeProfile(u);
        let value = p.generalScore;
        if (category === "coins") value = p.maxCoins;
        else if (category === "kills") value = p.maxKills;
        else if (category === "floor") value = p.maxFloor;
        else if (category === "blocks") value = p.maxBlocksTotal;
        else if (category === "games") value = p.gamesPlayed;
        else if (category === "block") value = p.maxBlocks[blockKey] ?? 0;
        return {
          username: p.username,
          discord: p.discord,
          tags: p.tags,
          value,
          generalScore: p.generalScore,
          maxFloor: p.maxFloor,
          maxCoins: p.maxCoins,
          maxKills: p.maxKills,
          maxBlocksTotal: p.maxBlocksTotal,
          gamesPlayed: p.gamesPlayed,
        };
      });

      items.sort((a, b) => b.value - a.value || b.generalScore - a.generalScore || a.username.localeCompare(b.username));
      return json({ category, blockKey, entries: items.slice(0, 50) });
    }

    /* ---- COMMUNITY: SEARCH PLAYERS ---- */
    if (path === "community" && method === "GET") {
      const q = (url.searchParams.get("q") ?? "").trim().toLowerCase();
      const stmt = q
        ? env.DB.prepare(
            `SELECT id, username, discord, tags_json, games_played, max_coins, max_kills, max_floor, max_blocks_total, max_blocks_json, created_at
             FROM users
             WHERE username_lower LIKE ?
             ORDER BY (max_coins + max_kills + max_floor + max_blocks_total + games_played) DESC
             LIMIT 30`,
          ).bind(`%${q}%`)
        : env.DB.prepare(
            `SELECT id, username, discord, tags_json, games_played, max_coins, max_kills, max_floor, max_blocks_total, max_blocks_json, created_at
             FROM users
             ORDER BY (max_coins + max_kills + max_floor + max_blocks_total + games_played) DESC
             LIMIT 30`,
          );
      const { results } = await stmt.all<UserRow>();
      return json({ players: results.map(serializeProfile) });
    }

    /* ---- COMMUNITY: SINGLE PLAYER PROFILE ---- */
    if (path.startsWith("community/") && method === "GET") {
      const uname = decodeURIComponent(path.slice("community/".length)).trim().toLowerCase();
      const row = await env.DB.prepare(`SELECT * FROM users WHERE username_lower = ?`)
        .bind(uname)
        .first<UserRow>();
      if (!row) return json({ error: "Jogador não encontrado." }, 404);
      return json({ player: serializeProfile(row) });
    }

    return json({ error: "Rota não encontrada." }, 404);
  } catch (err) {
    console.error("[API error]", err);
    return json({ error: "Erro interno no servidor." }, 500);
  }
};
