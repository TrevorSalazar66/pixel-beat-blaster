import { DOOR_COLS, DOOR_ROWS, PILLAR_HP, ROOM_H, ROOM_W, SECRET_WALL_HP, T, TILE } from "./tiles";
import {
  BIG_BOSS_ID,
  BOSS_IDS,
  MAX_ENEMIES_PER_ROOM,
  SEMI_BOSS_IDS,
  VARIANT_ENEMY_IDS,
  enemyCount,
  getDef,
  rollEnemyId,
  scaledDamage,
  scaledHp,
  scaledSpeedMult,
  type Enemy,
} from "./enemies";

export type Dir = "NORTH" | "SOUTH" | "EAST" | "WEST";
export type RoomType =
  | "SPAWN"
  | "NORMAL"
  | "SHOP"
  | "REWARD"
  | "BOSS"
  | "FORGE"
  | "SECRET"
  | "CHALLENGE";
export type RoomState = "UNVISITED" | "COMBAT" | "CLEARED";
export type RoomLayout = "STANDARD" | "L_SHAPE" | "T_SHAPE" | "ISLAND" | "PILLARS";

export type Door = { direction: Dir; locked: boolean; secret?: boolean };

export type Room = {
  id: string;
  gridX: number;
  gridY: number;
  type: RoomType;
  state: RoomState;
  tiles: number[][];
  enemies: Enemy[];
  doors: Door[];
  rewardTaken: boolean;
  layout: RoomLayout;
  /** vida dos pilares destrutiveis, indexada por "tx,ty" */
  pillars: Record<string, number>;
  /** emboscada pentagonal ja sorteada nesta sala */
  ambushed?: boolean;
  /** sala secreta oculta no mapa ate a parede rachada ser quebrada */
  secretHidden?: boolean;
  /** sala secreta armadilha (cheia de tiles ruins, elites/boss e loot pronto no chao) */
  secretTrap?: boolean;
  /** vida restante das paredes rachadas desta sala por direcao */
  secretWalls?: Partial<Record<Dir, number>>;
  /** progresso da sala de desafio: 0=altar, 1=onda 1, 2=onda 2, 3=concluida */
  challengeWave?: number;
};

export type PortalTier = "SEMIBOSS" | "BOSS" | "BIGBOSS";

export const getPortalTier = (level: number): PortalTier => {
  if (level > 0 && level % 15 === 0) return "BIGBOSS";
  if (level > 0 && level % 5 === 0) return "BOSS";
  return "SEMIBOSS";
};

export type Floor = {
  level: number;
  rooms: Record<string, Room>;
  startId: string;
  bossId: string;
  portalTier: PortalTier;
  hasShop: boolean;
  hasForge: boolean;
};

export const GRID = 5;
export const key = (x: number, y: number) => `${x},${y}`;

const DIRS: { dir: Dir; dx: number; dy: number }[] = [
  { dir: "NORTH", dx: 0, dy: -1 },
  { dir: "SOUTH", dx: 0, dy: 1 },
  { dir: "EAST", dx: 1, dy: 0 },
  { dir: "WEST", dx: -1, dy: 0 },
];

export const opposite = (d: Dir): Dir =>
  d === "NORTH" ? "SOUTH" : d === "SOUTH" ? "NORTH" : d === "EAST" ? "WEST" : "EAST";

export const dirDelta = (d: Dir) => DIRS.find((x) => x.dir === d)!;

function emptyTiles(): number[][] {
  const t: number[][] = [];
  for (let y = 0; y < ROOM_H; y++) {
    const row: number[] = [];
    for (let x = 0; x < ROOM_W; x++) {
      row.push(x === 0 || y === 0 || x === ROOM_W - 1 || y === ROOM_H - 1 ? T.WALL : T.FLOOR);
    }
    t.push(row);
  }
  return t;
}

function protectedCell(x: number, y: number) {
  // keep 2-tile-wide cross corridors from every door to the room center clear
  return DOOR_COLS.includes(x) || DOOR_ROWS.includes(y);
}

const LAYOUT_POOL: RoomLayout[] = ["STANDARD", "L_SHAPE", "T_SHAPE", "ISLAND", "PILLARS"];

export const pickLayout = (type: RoomType): RoomLayout => {
  if (type === "SHOP" || type === "SPAWN" || type === "FORGE" || type === "SECRET")
    return "STANDARD";
  if (type === "BOSS" || type === "CHALLENGE") return Math.random() < 0.5 ? "PILLARS" : "STANDARD";
  return LAYOUT_POOL[Math.floor(Math.random() * LAYOUT_POOL.length)]!;
};

const setTile = (tiles: number[][], x: number, y: number, id: number) => {
  if (x < 1 || y < 1 || x > ROOM_W - 2 || y > ROOM_H - 2) return;
  if (protectedCell(x, y)) return;
  tiles[y]![x] = id;
};

/** Paredes internas / fossos / pilares conforme o formato da sala. */
function applyLayout(room: Room) {
  const tiles = room.tiles;
  const layout = room.layout;

  if (layout === "L_SHAPE") {
    for (const y of [1, 2, 3, 6, 7, 8, 9]) setTile(tiles, 4, y, T.WALL);
    for (const x of [1, 2, 3, 4]) setTile(tiles, x, 8, T.WALL);
  } else if (layout === "T_SHAPE") {
    for (const y of [1, 2, 3, 6, 7, 8, 9]) setTile(tiles, 10, y, T.WALL);
    for (const x of [2, 3, 4, 5, 9, 10, 11, 12]) setTile(tiles, x, 2, T.WALL);
  } else if (layout === "ISLAND") {
    for (let y = 3; y <= ROOM_H - 4; y++)
      for (let x = 5; x <= ROOM_W - 6; x++) tiles[y]![x] = T.CHASM;
  } else if (layout === "PILLARS") {
    const spots = [
      [3, 2],
      [10, 2],
      [3, 7],
      [10, 7],
    ] as const;
    for (const [px, py] of spots) {
      for (let y = py; y <= py + 1; y++)
        for (let x = px; x <= px + 1; x++) {
          setTile(tiles, x, y, T.PILLAR);
          if (tiles[y]?.[x] === T.PILLAR) room.pillars[`${x},${y}`] = PILLAR_HP;
        }
    }
  }
}

/** Perigos ambientais e pisos ritmicos. */
function decorate(tiles: number[][], type: RoomType, secretTrap = false) {
  if (type === "SHOP" || type === "SPAWN" || type === "FORGE") return;
  if (type === "SECRET" && !secretTrap) return;
  if (type === "SECRET" && secretTrap) {
    const badTiles = [T.SPIKE, T.ICE, T.ACID, T.MUTE, T.REVERSE, T.CHASM];
    for (let y = 1; y < ROOM_H - 1; y++) {
      for (let x = 1; x < ROOM_W - 1; x++) {
        if (protectedCell(x, y)) continue;
        if (tiles[y]![x] !== T.FLOOR) continue;
        if (Math.random() < 0.28) {
          tiles[y]![x] = badTiles[Math.floor(Math.random() * badTiles.length)]!;
        }
      }
    }
    return;
  }
  const density = type === "BOSS" ? 0.05 : 0.11;
  for (let y = 1; y < ROOM_H - 1; y++) {
    for (let x = 1; x < ROOM_W - 1; x++) {
      if (protectedCell(x, y)) continue;
      if (tiles[y]![x] !== T.FLOOR) continue;
      if (Math.random() > density) continue;
      const r = Math.random();
      tiles[y]![x] = r < 0.45 ? T.ROCK : r < 0.8 ? T.CHASM : T.SPIKE;
    }
  }
}

/** Plataformas de BPM, pisos de efeito e armadilhas ambientais em manchas 2x2. */
function paintRhythmFloors(tiles: number[][], type: RoomType) {
  if (type === "SHOP" || type === "SPAWN" || type === "FORGE" || type === "SECRET") return;
  const pool: number[] = [
    T.BPM_UP,
    T.BPM_DOWN,
    T.AMPLIFIER,
    T.ICE,
    T.ACID,
    T.MUTE,
    T.BOOST,
    T.REVERSE,
  ];
  const shuffled = [...pool].sort(() => Math.random() - 0.5);
  const count = type === "BOSS" ? 2 : 2 + (Math.random() < 0.55 ? 1 : 0);
  const patches = shuffled.slice(0, count);

  for (const id of patches) {
    const bx = 1 + Math.floor(Math.random() * (ROOM_W - 3));
    const by = 1 + Math.floor(Math.random() * (ROOM_H - 3));
    for (let y = by; y <= by + 1; y++)
      for (let x = bx; x <= bx + 1; x++) {
        if (x < 1 || y < 1 || x > ROOM_W - 2 || y > ROOM_H - 2) continue;
        if (protectedCell(x, y)) continue;
        if (tiles[y]![x] === T.FLOOR) tiles[y]![x] = id;
      }
  }
}

function carveDoors(room: Room) {
  for (const d of room.doors) {
    const t = room.tiles;
    const tileId = d.secret ? T.SECRET_WALL : T.DOOR;
    if (d.direction === "NORTH") for (const c of DOOR_COLS) t[0]![c] = tileId;
    if (d.direction === "SOUTH") for (const c of DOOR_COLS) t[ROOM_H - 1]![c] = tileId;
    if (d.direction === "WEST") for (const r of DOOR_ROWS) t[r]![0] = tileId;
    if (d.direction === "EAST") for (const r of DOOR_ROWS) t[r]![ROOM_W - 1] = tileId;
  }
}

/** Quebra uma parede rachada ligando roomA na direcao dir a sala secreta vizinha. */
export function openSecretPassage(floor: Floor, roomA: Room, dir: Dir): Room | null {
  const doorA = roomA.doors.find((d) => d.direction === dir && d.secret);
  if (!doorA) return null;
  doorA.secret = false;
  if (roomA.secretWalls) delete roomA.secretWalls[dir];
  const setWall = (r: Room, d: Dir) => {
    if (d === "NORTH") for (const c of DOOR_COLS) r.tiles[0]![c] = T.DOOR;
    if (d === "SOUTH") for (const c of DOOR_COLS) r.tiles[ROOM_H - 1]![c] = T.DOOR;
    if (d === "WEST") for (const row of DOOR_ROWS) r.tiles[row]![0] = T.DOOR;
    if (d === "EAST") for (const row of DOOR_ROWS) r.tiles[row]![ROOM_W - 1] = T.DOOR;
  };
  setWall(roomA, dir);

  const dd = dirDelta(dir);
  const nid = key(roomA.gridX + dd.dx, roomA.gridY + dd.dy);
  const roomB = floor.rooms[nid];
  if (!roomB) return null;
  const back = opposite(dir);
  const doorB = roomB.doors.find((d) => d.direction === back);
  if (doorB) doorB.secret = false;
  if (roomB.secretWalls) delete roomB.secretWalls[back];
  setWall(roomB, back);
  roomA.secretHidden = false;
  roomB.secretHidden = false;
  return roomB;
}

export type FloorOptions = {
  forcedBossId?: string | undefined;
  enemyMult?: number | undefined;
  noEnemyCap?: boolean | undefined;
  forceShop?: boolean | undefined;
  forceForge?: boolean | undefined;
};

export function generateFloor(level: number, opts: FloorOptions = {}): Floor {
  /* Minimo de 6 salas (B1–B3), somando +1 sala a cada 3 andares (teto de 18 salas na grade 5x5) */
  const target = Math.min(18, 6 + Math.floor(Math.max(0, level - 1) / 3));
  const portalTier = getPortalTier(level);
  const cells = new Map<string, { x: number; y: number }>();
  let cx = 2;
  let cy = 2;
  cells.set(key(cx, cy), { x: cx, y: cy });

  let guard = 0;
  while (cells.size < target && guard++ < 2000) {
    const options = DIRS.map((d) => ({ x: cx + d.dx, y: cy + d.dy })).filter(
      (c) => c.x >= 0 && c.y >= 0 && c.x < GRID && c.y < GRID,
    );
    const pick = options[Math.floor(Math.random() * options.length)]!;
    cx = pick.x;
    cy = pick.y;
    if (!cells.has(key(cx, cy))) cells.set(key(cx, cy), { x: cx, y: cy });
    // occasionally jump back to an existing room to branch out
    if (Math.random() < 0.25) {
      const all = [...cells.values()];
      const back = all[Math.floor(Math.random() * all.length)]!;
      cx = back.x;
      cy = back.y;
    }
  }

  const rooms: Record<string, Room> = {};
  for (const c of cells.values()) {
    const doors: Door[] = DIRS.filter((d) => cells.has(key(c.x + d.dx, c.y + d.dy))).map((d) => ({
      direction: d.dir,
      locked: false,
    }));
    rooms[key(c.x, c.y)] = {
      id: key(c.x, c.y),
      gridX: c.x,
      gridY: c.y,
      type: "NORMAL",
      state: "UNVISITED",
      tiles: emptyTiles(),
      enemies: [],
      doors,
      rewardTaken: false,
      layout: "STANDARD",
      pillars: {},
    };
  }

  const startId = key(2, 2);
  rooms[startId]!.type = "SPAWN";
  rooms[startId]!.state = "CLEARED";

  // Calcula distancia real em passos (BFS) a partir da sala de origem para colocar o boss num extremo mais distante
  const bfsDist: Record<string, number> = { [startId]: 0 };
  const queue: string[] = [startId];
  while (queue.length > 0) {
    const curId = queue.shift()!;
    const curRoom = rooms[curId]!;
    const nextDist = (bfsDist[curId] ?? 0) + 1;
    for (const d of curRoom.doors) {
      const dd = dirDelta(d.direction);
      const nid = key(curRoom.gridX + dd.dx, curRoom.gridY + dd.dy);
      if (rooms[nid] && bfsDist[nid] === undefined) {
        bfsDist[nid] = nextDist;
        queue.push(nid);
      }
    }
  }

  const otherRooms = Object.values(rooms).filter((r) => r.id !== startId);
  const extremes = otherRooms.filter((r) => r.doors.length === 1);
  const bossPool = extremes.length > 0 ? extremes : otherRooms;
  let bossId = startId;
  let bestScore = -1;
  for (const r of bossPool) {
    const manhattan = Math.abs(r.gridX - 2) + Math.abs(r.gridY - 2);
    const steps = bfsDist[r.id] ?? manhattan;
    const score = steps * 10 + manhattan;
    if (score > bestScore) {
      bestScore = score;
      bossId = r.id;
    }
  }
  rooms[bossId]!.type = "BOSS";

  // Prioriza dead-ends e usa salas normais de fallback para garantir Loja (min 1 a cada 2 andares) e Forja (min 1 a cada 3 andares)
  const deadEnds = Object.values(rooms).filter(
    (r) => r.doors.length === 1 && r.id !== startId && r.id !== bossId,
  );
  const normalFallback = Object.values(rooms).filter(
    (r) => r.id !== startId && r.id !== bossId && !deadEnds.includes(r),
  );
  const candidates = [...deadEnds, ...normalFallback];
  let idx = 0;

  const needShop = opts.forceShop || level % 2 === 0 || Math.random() < 0.6;
  const needForge = opts.forceForge || level % 3 === 0 || Math.random() < 0.4;
  let hasShop = false;
  let hasForge = false;

  if (needShop && candidates[idx]) {
    candidates[idx]!.type = "SHOP";
    hasShop = true;
    idx++;
  }
  /* Possibilidade de uma segunda loja no mesmo andar (25% de chance se houver sala livre) */
  if (hasShop && candidates[idx] && Math.random() < 0.25) {
    candidates[idx]!.type = "SHOP";
    idx++;
  }
  if (needForge && candidates[idx]) {
    candidates[idx]!.type = "FORGE";
    hasForge = true;
    idx++;
  }
  /* Sala de Elite / Desafio (75% nos impares, 100% nos pares) */
  if (candidates[idx] && (level % 2 === 0 || Math.random() < 0.75)) {
    candidates[idx]!.type = "CHALLENGE";
    candidates[idx]!.challengeWave = 0;
    idx++;
  }
  if (candidates[idx] && Math.random() < 0.65) {
    candidates[idx]!.type = "REWARD";
    idx++;
  }

  /* Sala Secreta oculta (70% nos impares, 100% nos pares), adjacente a 1-2 salas (nunca Boss) */
  if (level % 2 === 0 || Math.random() < 0.7) {
    const secretSpots: { x: number; y: number; neighbors: { room: Room; dir: Dir }[] }[] = [];
    for (let sy = 0; sy < GRID; sy++) {
      for (let sx = 0; sx < GRID; sx++) {
        if (rooms[key(sx, sy)]) continue;
        const adj: { room: Room; dir: Dir }[] = [];
        let touchesBoss = false;
        for (const d of DIRS) {
          const nb = rooms[key(sx + d.dx, sy + d.dy)];
          if (!nb) continue;
          if (nb.type === "BOSS") {
            touchesBoss = true;
            break;
          }
          adj.push({ room: nb, dir: d.dir });
        }
        if (!touchesBoss && adj.length >= 1) {
          secretSpots.push({ x: sx, y: sy, neighbors: adj });
        }
      }
    }
    if (secretSpots.length > 0) {
      secretSpots.sort((a, b) => b.neighbors.length - a.neighbors.length);
      const top = secretSpots.slice(0, Math.min(3, secretSpots.length));
      const chosen = top[Math.floor(Math.random() * top.length)]!;
      const links = chosen.neighbors.slice(0, 2);
      const sid = key(chosen.x, chosen.y);
      const isTrap = Math.random() < 0.35;
      const secretRoom: Room = {
        id: sid,
        gridX: chosen.x,
        gridY: chosen.y,
        type: "SECRET",
        state: "UNVISITED",
        tiles: emptyTiles(),
        enemies: [],
        doors: links.map((l) => ({ direction: l.dir, locked: false, secret: true })),
        rewardTaken: false,
        layout: "STANDARD",
        pillars: {},
        secretHidden: true,
        secretTrap: isTrap,
        secretWalls: {},
      };
      for (const l of links) {
        const back = opposite(l.dir);
        l.room.doors.push({ direction: back, locked: false, secret: true });
        if (!l.room.secretWalls) l.room.secretWalls = {};
        l.room.secretWalls[back] = SECRET_WALL_HP;
      }
      rooms[sid] = secretRoom;
    }
  }

  for (const r of Object.values(rooms)) {
    r.layout = pickLayout(r.type);
    applyLayout(r);
    decorate(r.tiles, r.type, !!r.secretTrap);
    paintRhythmFloors(r.tiles, r.type);
    carveDoors(r);
    if (r.type === "SECRET" && r.secretTrap) {
      const eliteCount = 2 + Math.min(2, Math.floor(level / 3));
      r.enemies = spawnEliteWave(r, level, eliteCount, opts.enemyMult ?? 1, 0.25);
    } else if (
      r.type !== "SPAWN" &&
      r.type !== "SHOP" &&
      r.type !== "FORGE" &&
      r.type !== "SECRET" &&
      r.type !== "CHALLENGE"
    ) {
      r.enemies = spawnEnemies(r, level, opts);
    }
  }

  return { level, rooms, startId, bossId, portalTier, hasShop, hasForge };
}

export function forceRoomOnFloor(
  floor: Floor,
  currentRoomId: string,
  targetType: "SHOP" | "FORGE",
): { status: "already_exists" | "created" | "no_candidate"; roomId?: string } {
  const existing = Object.values(floor.rooms).find((r) => r.type === targetType);
  if (existing) return { status: "already_exists", roomId: existing.id };

  const protectedTypes: RoomType[] = ["SPAWN", "BOSS", "SHOP", "FORGE", "SECRET", "CHALLENGE"];
  const candidates = Object.values(floor.rooms).filter(
    (r) => !protectedTypes.includes(r.type) && r.id !== currentRoomId,
  );
  if (!candidates.length) return { status: "no_candidate" };

  candidates.sort((a, b) => {
    const score = (r: Room) =>
      (r.state === "UNVISITED" ? 0 : 4) +
      (r.doors.length === 1 ? 0 : 2) +
      (r.type === "NORMAL" ? 0 : 1);
    return score(a) - score(b);
  });

  const target = candidates[0]!;
  target.type = targetType;
  target.state = "UNVISITED";
  target.enemies = [];
  target.tiles = emptyTiles();
  target.pillars = {};
  target.layout = pickLayout(targetType);
  applyLayout(target);
  decorate(target.tiles, targetType);
  paintRhythmFloors(target.tiles, targetType);
  carveDoors(target);
  return { status: "created", roomId: target.id };
}

let uid = 0;
export function makeEnemy(
  defId: string,
  x: number,
  y: number,
  level: number,
  boss = false,
  enemyMult = 1,
): Enemy {
  const def = getDef(defId);
  const hp = Math.max(1, Math.round(scaledHp(def.hpBase, level) * enemyMult));
  return {
    uid: `e${uid++}`,
    defId: def.id,
    x,
    y,
    hp,
    maxHp: hp,
    damage: Math.max(1, Math.round(scaledDamage(def.damageBase, level) * enemyMult)),
    speed: def.speed * 26 * scaledSpeedMult(level) * enemyMult,
    behavior: def.behavior,
    color: def.color,
    size: boss
      ? def.id === BIG_BOSS_ID
        ? 76
        : SEMI_BOSS_IDS.includes(def.id)
          ? 48
          : 64
      : def.id === "pentagon_ambusher"
        ? 44
        : def.id === "infected_speaker"
          ? 42
          : def.id === "bass_dropper" || def.id === "bass_dropper_quake"
            ? 36
            : def.variant
              ? 30
              : 26,
    cooldown: def.fireRate ?? 1.6,
    spawnT: 0.5,
    hitFlash: 0,
    spikeT: 0,
    stun: 0,
    steps: 0,
    lock: null,
    vamp: 0,
    spawned: 0,
    dashT: 0,
    dvx: 0,
    dvy: 0,
    ang: Math.random() * Math.PI * 2,
    bspeed: 150 * scaledSpeedMult(level) * enemyMult,
    splits: 0,
  };
}

/** Gera uma onda de inimigos Elite (usada em Salas de Desafio e Salas Secretas Armadilha). */
export function spawnEliteWave(
  room: Room,
  level: number,
  count: number,
  enemyMult = 1,
  bossChance = 0,
): Enemy[] {
  const spots: { x: number; y: number }[] = [];
  for (let y = 2; y < ROOM_H - 2; y++) {
    for (let x = 2; x < ROOM_W - 2; x++) {
      const id = room.tiles[y]![x]!;
      if (id !== T.WALL && id !== T.ROCK && id !== T.CHASM && id !== T.PILLAR) {
        spots.push({ x: x * TILE + TILE / 2, y: y * TILE + TILE / 2 });
      }
    }
  }
  const out: Enemy[] = [];
  let hasSiren = false;
  const nonSirenVariants = VARIANT_ENEMY_IDS.filter((v) => v !== "siren_healer");
  for (let i = 0; i < count; i++) {
    if (!spots.length) break;
    const s = spots.splice(Math.floor(Math.random() * spots.length), 1)[0]!;
    const pool = hasSiren ? nonSirenVariants : VARIANT_ENEMY_IDS;
    const id = pool[Math.floor(Math.random() * pool.length)]!;
    if (id === "siren_healer") hasSiren = true;
    const e = makeEnemy(id, s.x, s.y, level, false, enemyMult);
    e.maxHp = Math.round(e.maxHp * 1.35);
    e.hp = e.maxHp;
    e.speed = e.speed * 1.08;
    e.spawnT = 0.7;
    out.push(e);
  }
  if (bossChance > 0 && Math.random() < bossChance) {
    const useFullBoss = level >= 4 && Math.random() < 0.4;
    const bossId = useFullBoss
      ? BOSS_IDS[Math.floor(Math.random() * BOSS_IDS.length)]!
      : SEMI_BOSS_IDS[Math.floor(Math.random() * SEMI_BOSS_IDS.length)]!;
    const b = makeEnemy(
      bossId,
      (ROOM_W * TILE) / 2,
      (ROOM_H * TILE) / 2 - 20,
      level,
      true,
      enemyMult,
    );
    b.spawnT = 0.8;
    if (b.behavior === "BOSS_BOUNCE_SPLIT") {
      const a = Math.random() * Math.PI * 2;
      b.dvx = Math.cos(a);
      b.dvy = Math.sin(a);
    }
    out.push(b);
  }
  return out;
}

export function spawnEnemies(room: Room, level: number, opts: FloorOptions = {}): Enemy[] {
  const mult = opts.enemyMult ?? 1;
  const spots: { x: number; y: number }[] = [];
  for (let y = 2; y < ROOM_H - 2; y++)
    for (let x = 2; x < ROOM_W - 2; x++)
      if (room.tiles[y]![x] === T.FLOOR)
        spots.push({ x: x * TILE + TILE / 2, y: y * TILE + TILE / 2 });

  if (room.type === "BOSS") {
    const tier = getPortalTier(level);
    const bossId =
      opts.forcedBossId ??
      (tier === "BIGBOSS"
        ? BIG_BOSS_ID
        : tier === "BOSS"
          ? BOSS_IDS[Math.floor(Math.random() * BOSS_IDS.length)]!
          : SEMI_BOSS_IDS[Math.floor(Math.random() * SEMI_BOSS_IDS.length)]!);
    const boss = makeEnemy(
      bossId,
      (ROOM_W * TILE) / 2,
      (ROOM_H * TILE) / 2 - 40,
      level,
      true,
      mult,
    );
    if (boss.behavior === "BOSS_BOUNCE_SPLIT") {
      const a = Math.random() * Math.PI * 2;
      boss.dvx = Math.cos(a);
      boss.dvy = Math.sin(a);
    }
    return [boss];
  }

  const baseCount = enemyCount(level);
  const n = opts.noEnemyCap
    ? Math.min(Math.max(baseCount * 2, MAX_ENEMIES_PER_ROOM + 4), spots.length)
    : Math.min(baseCount, spots.length, MAX_ENEMIES_PER_ROOM - 1);
  const out: Enemy[] = [];

  /* Caixa de Som Infectada: estrutura que invoca inimigos ate ser destruida */
  if (room.type === "NORMAL" && Math.random() < 0.3 && spots.length) {
    const s = spots.splice(Math.floor(Math.random() * spots.length), 1)[0]!;
    out.push(makeEnemy("infected_speaker", s.x, s.y, level, false, mult));
  }

  let hasSiren = false;
  for (let i = 0; i < n; i++) {
    if (!spots.length) break;
    const s = spots.splice(Math.floor(Math.random() * spots.length), 1)[0]!;
    let id = rollEnemyId(level);
    /* Limite de no maximo 1 Siren (suporte ou curandeira) ativa simultaneamente por sala */
    for (let tries = 0; tries < 8 && hasSiren && (id === "siren_support" || id === "siren_healer"); tries++) {
      id = rollEnemyId(level);
    }
    if (hasSiren && (id === "siren_support" || id === "siren_healer")) {
      id = "chaser_neon";
    }
    if (id === "siren_support" || id === "siren_healer") hasSiren = true;
    out.push(makeEnemy(id, s.x, s.y, level, false, mult));
  }
  return out;
}
