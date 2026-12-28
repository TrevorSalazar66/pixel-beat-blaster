import { useCallback, useEffect, useRef, useState } from "react";
import { getAudio, playDeath, playTrack, setMasterVolume, type TrackId } from "@/lib/chiptune";
import type { RunSubmission } from "@/lib/api";
import { TouchControls } from "./mobile/TouchControls";
import { MobileHUD } from "./mobile/MobileHUD";
import { SettingsModal } from "./mobile/SettingsModal";
import {
  findCheat,
  getEnemyMultiplier,
  getForcedBossId,
  toggleCheatState,
  type CheatState,
} from "./dungeon/cheats";

import { DeviceModal } from "./mobile/DeviceModal";
import { createTouchInput } from "./mobile/types";
import { detectDevice, useGameSettings, useOrientation } from "@/hooks/useMobileControls";
import { useHudLayout } from "@/hooks/useHudLayout";
import { Sequencer } from "./Sequencer";
import { SequencerEditor } from "./SequencerEditor";
import { HUD } from "./HUD";
import { MapModal } from "./MapModal";
import {
  ALL_BLOCK_SPECS,
  STEPS,
  TRACKS,
  blockKey,
  blockTag,
  countNotes,
  createPattern,
  getBlockCount,
  type BlockInventory,
  type Pattern,
  type Variant,
} from "./tracks";
import { PILLAR_HP, ROOM_H, ROOM_W, SECRET_WALL_HP, TILE, TILE_PROPS, T } from "./dungeon/tiles";
import {
  dirDelta,
  forceRoomOnFloor,
  generateFloor,
  key,
  makeEnemy,
  openSecretPassage,
  opposite,
  spawnEliteWave,
  spawnEnemies,
  type Dir,
  type Floor,
  type FloorOptions,
  type PortalTier,
  type Room,
} from "./dungeon/generate";
import { rollBlock } from "./dungeon/drops";
import {
  AMBUSH_CHANCE,
  BIG_BOSS_ID,
  BOSS_IDS,
  ELITE_NEON_PALETTE,
  MAX_ENEMIES_PER_ROOM,
  SEMI_BOSS_IDS,
  SPAWNER_ACTIVE_LIMIT,
  SPAWNER_BUDGET,
  applyEnemyFreeze,
  applyEnemyMark,
  applyEnemySlow,
  getDef,
  rollEnemyId,
  scaledDamage,
  scaledHp,
  scaledSpeedMult,
  type Enemy,
} from "./dungeon/enemies";
import { FORGE_INPUT, FORGE_PLUS_CHANCE, FORGE_VARIANT_CHANCE, forgeFee } from "./dungeon/shop";
import {
  CONSUMABLE_DEFS,
  MAX_CONSUMABLES,
  RELIC_DEFS,
  generateShopOffers,
  getConsumable,
  getRelic,
  recycleValue,
  rerollPrice,
  sellBlockValue,
  sellConsumableValue,
  totalConsumables,
  type ConsumableId,
  type ConsumableInventory,
  type RelicId,
  type ShopOffer,
} from "./dungeon/items";
import { ForgeModal } from "./ForgeModal";
import { InventoryModal } from "./InventoryModal";
import { ShopModal } from "./ShopModal";
import { BossIntroBanner } from "./BossIntroBanner";

const W = ROOM_W * TILE;
const H = ROOM_H * TILE;
const SIZE = 28;
const SPEED = 190;
const START_HP = 3;
const BASE_BPM = 120;
const MIN_BPM = 40;
const MAX_SHOP_BPM = 200;
const MAX_EFFECTIVE_BPM = 240;
const clampEffectiveBpm = (base: number, mod: number, od: boolean) =>
  Math.min(MAX_EFFECTIVE_BPM, Math.max(MIN_BPM, base + mod + (od ? 25 : 0)));

/** Traca um poligono regular centrado em (x,y) com raio r. */
function polyPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  sides: number,
  rot = 0,
) {
  ctx.beginPath();
  for (let i = 0; i < sides; i++) {
    const a = rot - Math.PI / 2 + (i * Math.PI * 2) / sides;
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

/** Estrela de N pontas (raio externo r, interno r*inner). */
function starPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  points = 5,
  inner = 0.45,
  rot = 0,
) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const rad = i % 2 === 0 ? r : r * inner;
    const a = rot - Math.PI / 2 + (i * Math.PI) / points;
    const px = x + Math.cos(a) * rad;
    const py = y + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

/** Desenha (fill ou stroke) a forma pedida no tamanho dado. */
function drawShape(
  ctx: CanvasRenderingContext2D,
  shape: string | undefined,
  x: number,
  y: number,
  r: number,
  rot: number,
  mode: "fill" | "stroke" = "fill",
) {
  switch (shape) {
    case "circle":
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      break;
    case "triangle":
      polyPath(ctx, x, y, r * 1.15, 3, rot);
      break;
    case "hexagon":
      polyPath(ctx, x, y, r * 1.08, 6, rot);
      break;
    case "pentagon":
      polyPath(ctx, x, y, r * 1.1, 5, rot);
      break;
    case "diamond":
      polyPath(ctx, x, y, r * 1.2, 4, rot + Math.PI / 4);
      break;
    case "star":
      starPath(ctx, x, y, r * 1.3, 5, 0.45, rot);
      break;
    default:
      if (mode === "fill") ctx.fillRect(x - r, y - r, r * 2, r * 2);
      else ctx.strokeRect(x - r, y - r, r * 2, r * 2);
      return;
  }
  if (mode === "fill") ctx.fill();
  else ctx.stroke();
}


type Vec = { x: number; y: number };
type Shot = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
  r: number;
  dmg: number;
  hostile: boolean;
  pierce: boolean;
  hit?: Set<string>;
  /** desaceleracao leve nos inimigos atingidos (s) */
  slow?: number;
  /** congelamento ultracurto (s) */
  freeze?: number;
  /** multiplicador de dano por inimigo atravessado (Kick A+) */
  pierceScale?: number;
  /** multiplicador de dano e velocidade por ricochete (Kick B+) */
  bounceScale?: number;
  /** quantidade de estilhaços ao explodir (Kick C+) */
  shatter?: number;
  /** explode em area ao impactar */
  explode?: boolean;
  /** persegue o inimigo mais proximo */
  homing?: number;
  /** skin do projetil por variacao do bloco */
  shape?: "square" | "circle" | "triangle" | "diamond" | "star";
  /** ricochetes restantes nas paredes */
  bounce?: number;
  /** explode sozinho ao fim da vida (bombas) */
  fuse?: boolean;
  /** raio/dano da explosao */
  boomR?: number;
};
type Blast = {
  x: number;
  y: number;
  t: number;
  hit: Set<string>;
  hostile?: boolean;
  dmg?: number;
  speed?: number;
  maxT?: number;
  color?: string;
  slow?: number | undefined;
  freeze?: number | undefined;
  markT?: number | undefined;
  markBonus?: number | undefined;
  markExplode?: boolean | undefined;
};
/** Poca de som: dano continuo em area (Synth A/A+). */
type Pool = {
  x: number;
  y: number;
  r: number;
  t: number;
  life: number;
  dmg: number;
  tick: number;
  /** expansao de raio em px/s (Synth A+) */
  growRate?: number;
  /** aplica dano residual apos sair da poca (Synth A+) */
  burnT?: number;
};
/** Feixe laser continuo (Synth B/B+). */
type Beam = {
  x: number;
  y: number;
  a: number;
  t: number;
  life: number;
  dmg: number;
  tick: number;
  /** rotacao angular em rad/s (Synth B+) */
  rotSpeed?: number;
};
type Pickup = {
  x: number;
  y: number;
  kind: "block" | "coin";
  track?: TrackId;
  variant?: Variant;
  rare?: boolean;
  color: string;
};

const emptyBlockInv = (): BlockInventory => ({});

type NeonDungeonProps = {
  onRunFinish?: (run: RunSubmission) => void;
  onExitToHub?: () => void;
};

export function NeonDungeon({ onRunFinish, onExitToHub }: NeonDungeonProps = {}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [pattern, setPattern] = useState<Pattern>(createPattern);
  const [currentStep, setCurrentStep] = useState(-1);
  const [running, setRunning] = useState(true);
  const [bpmMod, setBpmMod] = useState(0);
  const [reverseBeat, setReverseBeat] = useState(false);
  const [mutedBeat, setMutedBeat] = useState(false);
  const [paused, setPaused] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [blockInv, setBlockInv] = useState<BlockInventory>(emptyBlockInv);
  const [invOpen, setInvOpen] = useState(false);
  const [shopOpen, setShopOpen] = useState(false);
  const [shopMsg, setShopMsg] = useState<string | null>(null);
  const [, setShopTick] = useState(0);
  const [consumables, setConsumables] = useState<ConsumableInventory>({});
  const consumablesRef = useRef<ConsumableInventory>({});
  consumablesRef.current = consumables;
  const [quickSlots, setQuickSlots] = useState<[ConsumableId | null, ConsumableId | null]>([
    null,
    null,
  ]);
  const quickSlotsRef = useRef<[ConsumableId | null, ConsumableId | null]>([null, null]);
  quickSlotsRef.current = quickSlots;
  const [relics, setRelics] = useState<Partial<Record<RelicId, number>>>({});
  const relicsRef = useRef<Partial<Record<RelicId, number>>>({});
  relicsRef.current = relics;
  const overdriveT = useRef(0);
  const [overdriveActive, setOverdriveActive] = useState(false);
  const [forgeOpen, setForgeOpen] = useState(false);
  const [forgeMsg, setForgeMsg] = useState<string | null>(null);
  const [coins, setCoins] = useState(0);
  const [bpm, setBpm] = useState(120);
  const [maxHp, setMaxHp] = useState(START_HP);
  const [hp, setHp] = useState(START_HP);
  const [ghostHp, setGhostHp] = useState(0);
  const [kills, setKills] = useState(0);
  const [floor, setFloor] = useState<Floor>(() => generateFloor(1));
  const [roomId, setRoomId] = useState<string>(() => key(2, 2));
  const [roomState, setRoomState] = useState<Room["state"]>("CLEARED");
  const [dead, setDead] = useState(false);
  const [transition, setTransition] = useState<string | null>(null);
  const [bossIntro, setBossIntro] = useState<{
    tier: PortalTier;
    name: string;
    color: string;
  } | null>(null);
  const bossIntroTimerRef = useRef<number | null>(null);
  const [rewardBanner, setRewardBanner] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  /* ---------- mobile / touch (Módulo 4) ---------- */
  const [touchMode, setTouchMode] = useState<boolean | null>(null);
  const [askDevice, setAskDevice] = useState(false);
  const orientation = useOrientation();
  const { settings, update: updateSettings } = useGameSettings();
  const hudLayout = useHudLayout(orientation);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const autoFsTried = useRef(false);
  const [cheats, setCheats] = useState<CheatState>({});
  const cheatsRef = useRef<CheatState>(cheats);
  cheatsRef.current = cheats;

  const floorOptsFromCheats = (c: CheatState): FloorOptions => ({
    forcedBossId: getForcedBossId(c),
    enemyMult: getEnemyMultiplier(c),
    noEnemyCap: !!c.CM9,
  });

  const applyCheat = (code: string): string | void => {
    const def = findCheat(code);
    if (!def) return;
    runCheatedRef.current = true;

    if (def.code === "CM11") {
      const nextCons: ConsumableInventory = {};
      for (const c of CONSUMABLE_DEFS) nextCons[c.id] = 999;
      consumablesRef.current = nextCons;
      setConsumables(nextCons);

      const nextRelics: Partial<Record<RelicId, number>> = {};
      for (const r of RELIC_DEFS) nextRelics[r.id] = 999;
      relicsRef.current = nextRelics;
      setRelics(nextRelics);

      const nextBlocks: BlockInventory = {};
      for (const t of TRACKS) {
        for (const spec of ALL_BLOCK_SPECS) {
          nextBlocks[blockKey(t.id, spec.variant, spec.rare)] = 999;
        }
      }
      blockInvRef.current = nextBlocks;
      setBlockInv(nextBlocks);
      return "CM11: Todos os itens, relíquias e blocos adicionados (x999)!";
    }

    if (def.code === "CM3" || def.code === "CM4") {
      const targetType = def.code === "CM3" ? "SHOP" : "FORGE";
      const res = forceRoomOnFloor(floorRef.current, roomIdRef.current, targetType);
      bump();
      if (res.status === "created") {
        return `${def.code}: ${targetType === "SHOP" ? "Loja" : "Forja"} criada neste andar`;
      }
      if (res.status === "already_exists") {
        return `${def.code}: Este andar já tem ${targetType === "SHOP" ? "loja" : "forja"}`;
      }
      return `${def.code}: Nenhuma sala livre disponível`;
    }

    const prev = cheatsRef.current;
    const next = toggleCheatState(prev, def.code);
    cheatsRef.current = next;
    setCheats(next);

    if (def.code === "CM5-A" || def.code === "CM5-B" || def.code === "CM5-C") {
      const bossRoom = floorRef.current.rooms[floorRef.current.bossId];
      if (bossRoom && bossRoom.state === "UNVISITED") {
        bossRoom.enemies = spawnEnemies(
          bossRoom,
          floorRef.current.level,
          floorOptsFromCheats(next),
        );
      }
    }

    if (def.code === "CM8" || def.code === "CM10") {
      const oldMult = getEnemyMultiplier(prev);
      const newMult = getEnemyMultiplier(next);
      const ratio = newMult / oldMult;
      if (ratio !== 1) {
        for (const rm of Object.values(floorRef.current.rooms)) {
          for (const e of rm.enemies) {
            e.maxHp = Math.max(1, Math.round(e.maxHp * ratio));
            e.hp = Math.max(1, Math.min(e.maxHp, Math.round(e.hp * ratio)));
            e.damage = Math.max(1, Math.round(e.damage * ratio));
            e.speed = e.speed * ratio;
            if (e.bspeed !== undefined) e.bspeed = e.bspeed * ratio;
          }
        }
      }
    }

    if (def.code === "CM9") {
      const opts = floorOptsFromCheats(next);
      for (const rm of Object.values(floorRef.current.rooms)) {
        if (rm.type === "NORMAL" && rm.state === "UNVISITED") {
          rm.enemies = spawnEnemies(rm, floorRef.current.level, opts);
        }
      }
    }

    if (def.code === "CM2") bump();

    return `${def.code}: ${next[def.code] ? "ligado" : "desligado"}`;
  };

  const [hudEditing, setHudEditing] = useState(false);
  const touchInput = useRef(createTouchInput());
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const touchRef = useRef(false);
  touchRef.current = touchMode === true;
  const fireCd = useRef(0);
  const baseBpmRef = useRef(bpm);
  baseBpmRef.current = bpm;
  const bpmRef = useRef(bpm);
  bpmRef.current = clampEffectiveBpm(bpm, bpmMod, overdriveActive);
  const eliteBeatStep = useRef(0);
  const eliteBeatPulse = useRef(0);
  /** tiles temporarios convertidos por inimigos (ex: Bass-Quake -> BPM_DOWN / ICE por 4s) */
  const tempTiles = useRef<{ roomId: string; tx: number; ty: number; prev: number; t: number }[]>(
    [],
  );
  const maxHpRef = useRef(START_HP);
  const bpmModRef = useRef(0);
  bpmModRef.current = bpmMod;

  useEffect(() => {
    const d = detectDevice();
    if (d === "AMBIGUOUS") setAskDevice(true);
    else setTouchMode(d === "TOUCH");
  }, []);

  useEffect(() => {
    if (mounted) setMasterVolume(settings.volume);
  }, [settings.volume, mounted]);

  const patternRef = useRef(pattern);
  patternRef.current = pattern;
  const floorRef = useRef(floor);
  floorRef.current = floor;
  const roomIdRef = useRef(roomId);
  roomIdRef.current = roomId;
  const coinsRef = useRef(coins);
  maxHpRef.current = maxHp;
  coinsRef.current = coins;
  const blockInvRef = useRef(blockInv);
  blockInvRef.current = blockInv;
  const deadRef = useRef(dead);
  deadRef.current = dead;
  const frozenRef = useRef(false);
  frozenRef.current =
    paused ||
    editorOpen ||
    invOpen ||
    shopOpen ||
    bossIntro !== null ||
    dead ||
    settingsOpen ||
    mapOpen ||
    hudEditing ||
    forgeOpen ||
    transition !== null;

  const keys = useRef<Record<string, boolean>>({});
  const player = useRef<Vec>({ x: W / 2, y: H / 2 });
  const aimAngle = useRef(0);
  const aimVel = useRef(0);
  const mouse = useRef<Vec>({ x: W / 2 + 60, y: H / 2 });
  const shots = useRef<Shot[]>([]);
  const blasts = useRef<Blast[]>([]);
  const pickups = useRef<Pickup[]>([]);
  const roomPickups = useRef<Record<string, Pickup[]>>({});
  const shopStocks = useRef<Record<string, { offers: ShopOffer[]; rerolls: number }>>({});
  const shopNear = useRef(false);

  const addCoins = useCallback((delta: number) => {
    if (delta > 0) runCoinsRef.current += delta;
    const next = Math.max(0, coinsRef.current + delta);
    coinsRef.current = next;
    setCoins(next);
  }, []);
  const runCoinsRef = useRef(0);
  const runKillsRef = useRef(0);
  const runBlocksTotalRef = useRef(0);
  const runBlocksByKeyRef = useRef<Record<string, number>>({});
  const runCheatedRef = useRef(false);
  const runSubmittedRef = useRef(false);
  const onRunFinishRef = useRef(onRunFinish);
  onRunFinishRef.current = onRunFinish;

  const recordBlockCollected = useCallback((track: TrackId, rare: boolean, variant: Variant) => {
    const k = blockKey(track, variant, rare);
    runBlocksTotalRef.current += 1;
    runBlocksByKeyRef.current[k] = (runBlocksByKeyRef.current[k] ?? 0) + 1;
  }, []);

  const flushRunStats = useCallback(() => {
    if (runSubmittedRef.current) return;
    runSubmittedRef.current = true;
    onRunFinishRef.current?.({
      coins: runCoinsRef.current,
      kills: runKillsRef.current,
      floor: floorRef.current.level,
      blocksTotal: runBlocksTotalRef.current,
      blocksByKey: { ...runBlocksByKeyRef.current },
      cheated: runCheatedRef.current,
    });
  }, []);
  const pools = useRef<Pool[]>([]);
  const beams = useRef<Beam[]>([]);
  const dash = useRef({ x: 0, y: 0, t: 0 });
  const dashReadyRef = useRef(true);
  const dashStepsRef = useRef(STEPS);
  const [dashReady, setDashReady] = useState(true);
  const [dashProgress, setDashProgress] = useState(1);
  const hatStrideT = useRef(0);
  const hatStrideBonus = useRef(1);
  const lastMove = useRef({ x: 0, y: 0 });
  const hpRef = useRef(hp);
  hpRef.current = hp;
  const ghostHpRef = useRef(0);
  const ghostTimerRef = useRef(0);
  const ghostCounterRef = useRef(0);
  const vampPlus = useRef(0);
  const vamp = useRef(0);
  const shield = useRef(0);
  const pulse = useRef(0);
  const invuln = useRef(0);
  const portalReadyAt = useRef(0);
  const chillT = useRef(0);
  const acidT = useRef(0);
  const acidTick = useRef(0);
  const boostT = useRef(0);
  const reverseRef = useRef(false);
  const mutedRef = useRef(false);
  const spikeT = useRef(0);
  const glitch = useRef(0);
  const forgeNear = useRef(false);
  const floorsSinceShop = useRef(0);
  const floorsSinceForge = useRef(0);

  const room = () => floorRef.current.rooms[roomIdRef.current]!;

  /* ---------- editor actions ---------- */
  /** Move blocos na mochila unificada (A/B/C nas versoes pura e Plus +). */
  const giveBlock = useCallback((track: TrackId, rare: boolean, variant: Variant, d: number) => {
    const k = blockKey(track, variant, rare);
    setBlockInv((inv) => {
      const next = { ...inv, [k]: Math.max(0, (inv[k] ?? 0) + d) };
      blockInvRef.current = next;
      return next;
    });
  }, []);

  const placeBlock = useCallback(
    (t: number, s: number, block: { track: TrackId; rare: boolean; variant: Variant }) => {
      const prev = patternRef.current[t]?.[s] ?? null;
      if (!cheatsRef.current.CM1) {
        giveBlock(block.track, block.rare, block.variant, -1);
        if (prev) giveBlock(TRACKS[t]!.id, prev.rare, prev.variant, 1);
      }
      setPattern((p) =>
        p.map((row, i) =>
          i === t
            ? row.map((c, j) => (j === s ? { rare: block.rare, variant: block.variant } : c))
            : row,
        ),
      );
    },
    [giveBlock],
  );

  const removeBlock = useCallback(
    (t: number, s: number) => {
      const prev = patternRef.current[t]?.[s] ?? null;
      if (!prev) return;
      if (!cheatsRef.current.CM1) {
        giveBlock(TRACKS[t]!.id, prev.rare, prev.variant, 1);
      }
      setPattern((p) =>
        p.map((row, i) => (i === t ? row.map((c, j) => (j === s ? null : c)) : row)),
      );
    },
    [giveBlock],
  );

  /* ---------- forja: gera variacoes B, C e raramente versoes Plus (+) ---------- */
  const forge = useCallback(
    (track: TrackId) => {
      const level = floorRef.current.level;
      const fee = forgeFee(level);
      const infCoins = !!cheatsRef.current.CM7;
      const infBlocks = !!cheatsRef.current.CM1;
      const haveA = getBlockCount(blockInvRef.current, track, 0, false);
      if ((!infCoins && coinsRef.current < fee) || (!infBlocks && haveA < FORGE_INPUT)) {
        setForgeMsg("Blocos A ou notas insuficientes.");
        return;
      }
      if (!infCoins) addCoins(-fee);
      if (!infBlocks) giveBlock(track, false, 0, -FORGE_INPUT);

      const roll = Math.random();
      let variant: Variant = 0;
      let rare = false;
      if (roll < FORGE_PLUS_CHANCE) {
        rare = true;
        variant = (Math.floor(Math.random() * 3) as Variant);
      } else if (roll < FORGE_PLUS_CHANCE + FORGE_VARIANT_CHANCE) {
        variant = 1;
      } else if (roll < FORGE_PLUS_CHANCE + FORGE_VARIANT_CHANCE * 2) {
        variant = 2;
      }
      giveBlock(track, rare, variant, 1);
      recordBlockCollected(track, rare, variant);
      const tag = blockTag(variant, rare);
      setForgeMsg(
        rare
          ? `Forjado bloco raro ${tag}!`
          : variant === 0
            ? "A fusão colapsou num bloco A."
            : `Forjado: variação ${tag}!`,
      );
      playTrack(track);
    },
    [addCoins, giveBlock],
  );

  /* ---------- helpers ---------- */
  const tileAt = (r: Room, px: number, py: number) => {
    const tx = Math.floor(px / TILE);
    const ty = Math.floor(py / TILE);
    if (tx < 0 || ty < 0 || tx >= ROOM_W || ty >= ROOM_H) return T.WALL as number;
    return r.tiles[ty]![tx]!;
  };

  /** Pinta temporariamente um tile de chao (T.FLOOR) e reverte apos duration segundos. */
  const paintTempTile = (
    r: Room,
    tx: number,
    ty: number,
    newTile: number,
    duration: number,
  ) => {
    if (tx <= 0 || ty <= 0 || tx >= ROOM_W - 1 || ty >= ROOM_H - 1) return false;
    const existing = tempTiles.current.find(
      (tt) => tt.roomId === r.id && tt.tx === tx && tt.ty === ty,
    );
    if (existing) {
      existing.t = Math.max(existing.t, duration);
      r.tiles[ty]![tx] = newTile;
      return true;
    }
    if (r.tiles[ty]?.[tx] === T.FLOOR) {
      tempTiles.current.push({ roomId: r.id, tx, ty, prev: T.FLOOR, t: duration });
      r.tiles[ty]![tx] = newTile;
      return true;
    }
    return false;
  };

  const solidFor = (r: Room, px: number, py: number, flying = false) => {
    const id = tileAt(r, px, py);
    if (id === T.DOOR) return r.doors.some((d) => d.locked);
    if (id === T.CHASM) return !flying;
    return TILE_PROPS[id]?.solid ?? true;
  };

  const blocksShot = (r: Room, px: number, py: number) => {
    const id = tileAt(r, px, py);
    if (id === T.DOOR) return r.doors.some((d) => d.locked);
    return TILE_PROPS[id]?.blocksShots ?? true;
  };

  const bump = () => setFloor((f) => ({ ...f }));

  /** Tile onde um inimigo ou item pode existir (portas/portais nao contam). */
  const passableForEnemy = (r: Room, px: number, py: number, flying: boolean) => {
    const tx = Math.floor(px / TILE);
    const ty = Math.floor(py / TILE);
    if (tx < 1 || ty < 1 || tx > ROOM_W - 2 || ty > ROOM_H - 2) return false;
    const id = r.tiles[ty]![tx]!;
    if (id === T.DOOR || id === T.PORTAL) return false;
    if (id === T.CHASM) return flying;
    return !(TILE_PROPS[id]?.solid ?? true);
  };

  /** Colisao do inimigo considerando o corpo inteiro: nunca sai da sala. */
  const enemyBlocked = (r: Room, px: number, py: number, flying: boolean, size: number) => {
    const h = Math.max(6, size / 2 - 4);
    return (
      !passableForEnemy(r, px - h, py - h, flying) ||
      !passableForEnemy(r, px + h, py - h, flying) ||
      !passableForEnemy(r, px - h, py + h, flying) ||
      !passableForEnemy(r, px + h, py + h, flying)
    );
  };

  /** Mantem o inimigo dentro dos limites internos da sala. */
  const clampToRoom = (e: { x: number; y: number; size: number }) => {
    const h = e.size / 2;
    e.x = Math.min(Math.max(e.x, TILE + h), W - TILE - h);
    e.y = Math.min(Math.max(e.y, TILE + h), H - TILE - h);
  };

  /** Linha de visao: inimigos so atiram se houver caminho livre. */
  const hasLineOfSight = (r: Room, ax: number, ay: number, bx: number, by: number) => {
    const d = Math.hypot(bx - ax, by - ay) || 1;
    for (let t = 16; t < d; t += 14) {
      if (blocksShot(r, ax + ((bx - ax) / d) * t, ay + ((by - ay) / d) * t)) return false;
    }
    return true;
  };

  /** Procura o piso normal (T.FLOOR) mais proximo, evitando armadilhas, botoes de ritmo, portas e portal. */
  const safeDropSpot = (r: Room, px: number, py: number) => {
    const portalTileX = Math.floor(ROOM_W / 2);
    const portalTileY = Math.floor(ROOM_H / 2);
    const hasPortal = r.tiles[portalTileY]?.[portalTileX] === T.PORTAL;

    const isOk = (x: number, y: number) => {
      const tx = Math.floor(x / TILE);
      const ty = Math.floor(y / TILE);
      if (tx < 1 || ty < 1 || tx > ROOM_W - 2 || ty > ROOM_H - 2) return false;
      const id = r.tiles[ty]![tx]!;
      /* Apenas piso normal limpo (exclui paredes, fossos, espinhos, portas, portal e pisos BPM/Amplificador) */
      if (id !== T.FLOOR) return false;
      /* Mantem 1 tile de folga ao redor do portal do boss para evitar teleporte acidental ao coletar drops */
      if (hasPortal && Math.abs(tx - portalTileX) <= 1 && Math.abs(ty - portalTileY) <= 1) {
        return false;
      }
      return true;
    };
    if (isOk(px, py)) return { x: px, y: py };
    const tx = Math.floor(px / TILE);
    const ty = Math.floor(py / TILE);
    for (let ring = 1; ring < Math.max(ROOM_W, ROOM_H); ring++) {
      for (let oy = -ring; oy <= ring; oy++) {
        for (let ox = -ring; ox <= ring; ox++) {
          if (Math.max(Math.abs(ox), Math.abs(oy)) !== ring) continue;
          const cx = (tx + ox) * TILE + TILE / 2;
          const cy = (ty + oy) * TILE + TILE / 2;
          if (isOk(cx, cy)) return { x: cx, y: cy };
        }
      }
    }
    return { x: TILE * 2 + TILE / 2, y: TILE * 2 + TILE / 2 };
  };

  /** Pilares destrutiveis absorvem dano ate serem destruidos. */
  const hitPillar = (r: Room, px: number, py: number, dmg: number) => {
    const tx = Math.floor(px / TILE);
    const ty = Math.floor(py / TILE);
    if (r.tiles[ty]?.[tx] === T.SECRET_WALL) {
      const dir: Dir =
        ty === 0 ? "NORTH" : ty === ROOM_H - 1 ? "SOUTH" : tx === 0 ? "WEST" : "EAST";
      if (!r.secretWalls) r.secretWalls = {};
      const left = (r.secretWalls[dir] ?? SECRET_WALL_HP) - dmg;
      if (left <= 0) {
        const opened = openSecretPassage(floorRef.current, r, dir);
        if (opened) {
          blasts.current.push({
            x: px,
            y: py,
            t: 0,
            hit: new Set(),
            color: "#b14dff",
            dmg: 0,
            speed: 220,
            maxT: 0.4,
          });
          playTrack("synth");
          setRewardBanner("PASSAGEM SECRETA ABERTA!");
          window.setTimeout(() => setRewardBanner(null), 2400);
          bump();
        }
      } else {
        r.secretWalls[dir] = left;
      }
      return true;
    }
    if (r.tiles[ty]?.[tx] !== T.PILLAR) return false;
    const k = `${tx},${ty}`;
    const left = (r.pillars[k] ?? PILLAR_HP) - dmg;
    if (left <= 0) {
      delete r.pillars[k];
      r.tiles[ty]![tx] = T.FLOOR;
    } else r.pillars[k] = left;
    return true;
  };

  /** Concede uma reliquia passiva aleatoria disponivel (usado em Desafio e Sala Secreta). */
  const grantRandomRelic = useCallback((allowHeart = true): string => {
    const avail = RELIC_DEFS.filter((r) => {
      if (r.rare && !allowHeart) return false;
      const count = relicsRef.current[r.id] ?? 0;
      if (!r.stackable && count > 0) return false;
      if (r.maxStacks && count >= r.maxStacks) return false;
      return true;
    });
    const pick = avail.length > 0 ? avail[Math.floor(Math.random() * avail.length)]! : getRelic("preamp");
    setRelics((prev) => {
      const next = { ...prev, [pick.id]: (prev[pick.id] ?? 0) + 1 };
      relicsRef.current = next;
      return next;
    });
    if (pick.id === "synth_heart") {
      setMaxHp((m) => m + 1);
      setHp((h) => h + 1);
    }
    return pick.name;
  }, []);

  const grantGhostHp = useCallback((amount: number, dur: number, counterDmg = 0) => {
    const next = Math.max(ghostHpRef.current, amount);
    ghostHpRef.current = next;
    ghostTimerRef.current = Math.max(ghostTimerRef.current, dur);
    ghostCounterRef.current = Math.max(ghostCounterRef.current, counterDmg);
    setGhostHp(next);
  }, []);

  const damagePlayer = useCallback((amount: number) => {
    if (cheatsRef.current.CM6 || invuln.current > 0 || deadRef.current) return;
    let remaining = amount;
    if (ghostHpRef.current > 0) {
      if (ghostCounterRef.current > 0) {
        blasts.current.push({
          x: player.current.x,
          y: player.current.y,
          t: 0,
          hit: new Set(),
          color: "#2ec8ff",
          dmg: ghostCounterRef.current,
          speed: 320,
          maxT: 0.45,
        });
        ghostCounterRef.current = 0;
      }
      const absorbed = Math.min(ghostHpRef.current, remaining);
      ghostHpRef.current -= absorbed;
      setGhostHp(ghostHpRef.current);
      remaining -= absorbed;
      if (remaining <= 0) return;
    }
    invuln.current = 1;
    setHp((h) => {
      /* Protecao absoluta anti-hitkill: ataque unico com vida cheia nunca zera o HP */
      const safeDmg = h >= maxHpRef.current && maxHpRef.current >= 2 ? Math.min(remaining, maxHpRef.current - 1) : remaining;
      const n = Math.max(0, h - safeDmg);
      if (n === 0) {
        setDead(true);
        deadRef.current = true;
        glitch.current = 1;
        playDeath();
        flushRunStats();
      }
      return n;
    });
  }, []);

  const clearRoom = useCallback((r: Room, dropReward = true) => {
    r.state = "CLEARED";
    r.doors.forEach((d) => (d.locked = false));

    /* Coloca o portal ANTES de sortear os pontos de drop para nenhum bloco cair sobre ele */
    if (r.type === "BOSS") {
      r.tiles[Math.floor(ROOM_H / 2)]![Math.floor(ROOM_W / 2)] = T.PORTAL;
      portalReadyAt.current = performance.now() + 1200;
    }

    const canDrop =
      dropReward &&
      (r.type === "NORMAL" || r.type === "REWARD" || r.type === "BOSS" || r.type === "CHALLENGE");
    if (canDrop && r.type === "CHALLENGE") {
      const relName = grantRandomRelic(true);
      const t1 = rollBlock();
      const tr1 = TRACKS.find((x) => x.id === t1)!;
      const isPlus1 = Math.random() < 0.45;
      const var1: Variant = isPlus1
        ? (Math.floor(Math.random() * 3) as Variant)
        : Math.random() < 0.5
          ? 1
          : 2;
      const t2 = rollBlock();
      const tr2 = TRACKS.find((x) => x.id === t2)!;
      const sp1 = safeDropSpot(r, W / 2 - 40, H / 2);
      const sp2 = safeDropSpot(r, W / 2 + 40, H / 2);
      pickups.current.push(
        { x: sp1.x, y: sp1.y, kind: "block", track: t1, variant: var1, rare: isPlus1, color: isPlus1 ? "#ffffff" : tr1.color },
        { x: sp2.x, y: sp2.y, kind: "block", track: t2, variant: 0, rare: false, color: tr2.color },
      );
      const goldN = 10 + Math.floor(Math.random() * 7);
      for (let i = 0; i < goldN; i++) {
        const sp = safeDropSpot(r, W / 2 + (Math.random() - 0.5) * 160, H / 2 + (Math.random() - 0.5) * 100);
        pickups.current.push({ x: sp.x, y: sp.y, kind: "coin", color: "#ffe23d" });
      }
      setRewardBanner(`DESAFIO VENCIDO! Relíquia: ${relName} · +2 Blocos · +${goldN} ♪`);
      window.setTimeout(() => setRewardBanner(null), 3500);
    } else if (dropReward && r.type === "SECRET" && r.secretTrap) {
      const relName = grantRandomRelic(true);
      setRewardBanner(`ARMADILHA VENCIDA! Relíquia bônus: ${relName}`);
      window.setTimeout(() => setRewardBanner(null), 3200);
    } else if (canDrop) {
      const tier = floorRef.current.portalTier;
      const n =
        r.type === "BOSS" ? (tier === "BIGBOSS" ? 4 : tier === "BOSS" ? 3 : 2) : 1;
      for (let i = 0; i < n; i++) {
        const track = rollBlock();
        const t = TRACKS.find((x) => x.id === track)!;
        const baseY = r.type === "BOSS" ? H / 2 + TILE * 2 : H / 2;
        const spot = safeDropSpot(r, W / 2 + (i - (n - 1) / 2) * 52, baseY);
        pickups.current.push({
          x: spot.x,
          y: spot.y,
          kind: "block",
          track,
          color: t.color,
        });
      }

      /* Recompensas de marco: a cada 5 andares (Boss) e 15 andares (Big Boss) */
      if (r.type === "BOSS" && (tier === "BOSS" || tier === "BIGBOSS")) {
        let hpBonus = 1;
        const notes: string[] = ["+1 HP Máx"];
        const rareRoll = Math.random();
        if (tier === "BIGBOSS") {
          const plusTrack = rollBlock();
          const plusVar = Math.floor(Math.random() * 3) as Variant;
          giveBlock(plusTrack, true, plusVar, 1);
          notes.push(`Bloco ${plusTrack.toUpperCase()} ${blockTag(plusVar, true)}`);
          if (rareRoll < 0.5) {
            hpBonus += 1;
            notes.push("+1 HP Máx Raro!");
          }
        } else if (rareRoll < 0.25) {
          if (Math.random() < 0.5) {
            hpBonus += 1;
            notes.push("+1 HP Máx Raro!");
          } else {
            const plusTrack = rollBlock();
            const plusVar = Math.floor(Math.random() * 3) as Variant;
            giveBlock(plusTrack, true, plusVar, 1);
            notes.push(`Bloco ${plusTrack.toUpperCase()} ${blockTag(plusVar, true)}`);
          }
        }
        setMaxHp((m) => m + hpBonus);
        setHp((h) => Math.min(maxHpRef.current + hpBonus, h + hpBonus + (tier === "BIGBOSS" ? 1 : 0)));
        setRewardBanner(
          `${tier === "BIGBOSS" ? "BIG BOSS DERROTADO!" : "BOSS DERROTADO!"} ${notes.join(" · ")}`,
        );
        window.setTimeout(() => setRewardBanner(null), 3200);
      }
    }
    setRoomState("CLEARED");
    bump();
  }, [giveBlock, grantRandomRelic]);

  const ensureShopStock = useCallback((r: Room) => {
    if (r.type !== "SHOP" || shopStocks.current[r.id]) return;
    shopStocks.current[r.id] = {
      offers: generateShopOffers(floorRef.current.level, relicsRef.current, baseBpmRef.current),
      rerolls: 0,
    };
  }, []);

  const enterRoom = useCallback(
    (r: Room) => {
      ensureShopStock(r);
      if (r.type === "SECRET") {
        r.secretHidden = false;
        if (!r.rewardTaken) {
          r.rewardTaken = true;
          if (r.secretTrap) {
            /* Sala Armadilha: loot ja disponivel no chao + inimigos de elite / boss */
            const goldN = 10 + Math.floor(Math.random() * 7);
            for (let i = 0; i < goldN; i++) {
              const sp = safeDropSpot(
                r,
                W / 2 + (Math.random() - 0.5) * 260,
                H / 2 + (Math.random() - 0.5) * 180,
              );
              pickups.current.push({ x: sp.x, y: sp.y, kind: "coin", color: "#ffe23d" });
            }
            for (let i = 0; i < 2; i++) {
              const trId = rollBlock();
              const tr = TRACKS.find((x) => x.id === trId)!;
              const isPlus = i === 0 && Math.random() < 0.5;
              const v: Variant = isPlus
                ? (Math.floor(Math.random() * 3) as Variant)
                : Math.random() < 0.5
                  ? 1
                  : 2;
              const sp = safeDropSpot(r, W / 2 + (i === 0 ? -50 : 50), H / 2);
              pickups.current.push({
                x: sp.x,
                y: sp.y,
                kind: "block",
                track: trId,
                variant: v,
                rare: isPlus,
                color: isPlus ? "#ffffff" : tr.color,
              });
            }
            setRewardBanner("SALA ARMADILHA! Colete o saque e sobreviva!");
            window.setTimeout(() => setRewardBanner(null), 3000);
          } else {
            /* Tesouro Secreto pacifico */
            const notes: string[] = [];
            const trId = rollBlock();
            const tr = TRACKS.find((x) => x.id === trId)!;
            const isPlus = Math.random() < 0.5;
            const v: Variant = isPlus
              ? (Math.floor(Math.random() * 3) as Variant)
              : Math.random() < 0.5
                ? 1
                : 2;
            const spB = safeDropSpot(r, W / 2, H / 2);
            pickups.current.push({
              x: spB.x,
              y: spB.y,
              kind: "block",
              track: trId,
              variant: v,
              rare: isPlus,
              color: isPlus ? "#ffffff" : tr.color,
            });
            notes.push(`Bloco ${tr.short} ${blockTag(v, isPlus)}`);

            const goldN = 8 + Math.floor(Math.random() * 7);
            for (let i = 0; i < goldN; i++) {
              const sp = safeDropSpot(
                r,
                W / 2 + (Math.random() - 0.5) * 180,
                H / 2 + (Math.random() - 0.5) * 120,
              );
              pickups.current.push({ x: sp.x, y: sp.y, kind: "coin", color: "#ffe23d" });
            }

            const cons = CONSUMABLE_DEFS[Math.floor(Math.random() * CONSUMABLE_DEFS.length)]!;
            if (totalConsumables(consumablesRef.current) < MAX_CONSUMABLES) {
              const nextCons: ConsumableInventory = {
                ...consumablesRef.current,
                [cons.id]: (consumablesRef.current[cons.id] ?? 0) + 1,
              };
              consumablesRef.current = nextCons;
              setConsumables(nextCons);
              notes.push(cons.name);
            } else {
              addCoins(10);
              notes.push("+10 ♪");
            }

            if (Math.random() < 0.2) {
              notes.push(`Relíquia: ${grantRandomRelic(false)}`);
            }
            setRewardBanner(`SALA SECRETA! ${notes.join(" · ")}`);
            window.setTimeout(() => setRewardBanner(null), 3200);
          }
        }
      }
      if (r.state === "UNVISITED") {
        if (r.enemies.length > 0) {
          r.state = "COMBAT";
          r.doors.forEach((d) => (d.locked = true));
          setRoomState("COMBAT");
          const featured =
            r.enemies.find((e) => e.defId === BIG_BOSS_ID) ??
            r.enemies.find((e) => BOSS_IDS.includes(e.defId)) ??
            r.enemies.find((e) => SEMI_BOSS_IDS.includes(e.defId));
          if (featured) {
            const def = getDef(featured.defId);
            const tier: PortalTier =
              featured.defId === BIG_BOSS_ID
                ? "BIGBOSS"
                : BOSS_IDS.includes(featured.defId)
                  ? "BOSS"
                  : "SEMIBOSS";
            if (bossIntroTimerRef.current !== null) clearTimeout(bossIntroTimerRef.current);
            setBossIntro({ tier, name: def.name, color: def.color });
            playTrack("kick");
            playTrack("synth");
            bossIntroTimerRef.current = window.setTimeout(() => {
              setBossIntro(null);
              bossIntroTimerRef.current = null;
            }, 2100);
          }
        } else {
          /* Salas pacificas (SHOP, FORGE, SPAWN, SECRET tesouro, CHALLENGE antes do altar) */
          clearRoom(r, false);
        }
      } else {
        setRoomState(r.state);
      }
      bump();
    },
    [addCoins, clearRoom, ensureShopStock, grantRandomRelic],
  );

  const goToFloor = useCallback((level: number) => {
    tempTiles.current = [];
    const f = generateFloor(level, {
      ...floorOptsFromCheats(cheatsRef.current),
      forceShop: floorsSinceShop.current >= 1,
      forceForge: floorsSinceForge.current >= 2,
    });
    floorsSinceShop.current = f.hasShop ? 0 : floorsSinceShop.current + 1;
    floorsSinceForge.current = f.hasForge ? 0 : floorsSinceForge.current + 1;
    const tierLabel =
      f.portalTier === "BIGBOSS"
        ? " — BIG BOSS!"
        : f.portalTier === "BOSS"
          ? " — BOSS!"
          : "";
    setTransition(`Carregando Andar B${level}${tierLabel}`);
    floorRef.current = f;
    setFloor(f);
    setRoomId(f.startId);
    roomIdRef.current = f.startId;
    setRoomState("CLEARED");
    bpmModRef.current = 0;
    setBpmMod(0);
    chillT.current = 0;
    acidT.current = 0;
    acidTick.current = 0;
    boostT.current = 0;
    reverseRef.current = false;
    setReverseBeat(false);
    mutedRef.current = false;
    setMutedBeat(false);
    player.current = { x: W / 2, y: H / 2 };
    shots.current = [];
    blasts.current = [];
    pools.current = [];
    beams.current = [];
    pickups.current = [];
    roomPickups.current = {};
    shopStocks.current = {};
    setShopOpen(false);
    if (bossIntroTimerRef.current !== null) {
      clearTimeout(bossIntroTimerRef.current);
      bossIntroTimerRef.current = null;
    }
    setBossIntro(null);
    window.setTimeout(() => setTransition(null), 900);
  }, []);

  const restart = useCallback(() => {
    blockInvRef.current = emptyBlockInv();
    setBlockInv(emptyBlockInv());
    consumablesRef.current = {};
    setConsumables({});
    quickSlotsRef.current = [null, null];
    setQuickSlots([null, null]);
    relicsRef.current = {};
    setRelics({});
    overdriveT.current = 0;
    setOverdriveActive(false);
    dash.current = { x: 0, y: 0, t: 0 };
    dashReadyRef.current = true;
    dashStepsRef.current = STEPS;
    setDashReady(true);
    setDashProgress(1);
    hatStrideT.current = 0;
    setInvOpen(false);
    setShopOpen(false);
    setShopMsg(null);
    shopStocks.current = {};
    setForgeOpen(false);
    setForgeMsg(null);
    setPattern(createPattern());
    coinsRef.current = 0;
    setCoins(0);
    setKills(0);
    setBpm(120);
    bpmModRef.current = 0;
    setBpmMod(0);
    setMaxHp(START_HP);
    setHp(START_HP);
    ghostHpRef.current = 0;
    ghostTimerRef.current = 0;
    ghostCounterRef.current = 0;
    setGhostHp(0);
    vamp.current = 0;
    vampPlus.current = 0;
    setDead(false);
    deadRef.current = false;
    glitch.current = 0;
    setPaused(false);
    setEditorOpen(false);
    setMapOpen(false);
    setRewardBanner(null);
    floorsSinceShop.current = 0;
    floorsSinceForge.current = 0;
    runCoinsRef.current = 0;
    runKillsRef.current = 0;
    runBlocksTotalRef.current = 0;
    runBlocksByKeyRef.current = {};
    runCheatedRef.current = Object.values(cheatsRef.current).some(Boolean);
    runSubmittedRef.current = false;
    goToFloor(1);
  }, [goToFloor]);

  /* ---- dash ativo: 1x por loop completo do Mix (16 passos), nao acumulavel ---- */
  const triggerDash = useCallback(() => {
    if (frozenRef.current || !dashReadyRef.current || dash.current.t > 0) return;
    let dx = 0;
    let dy = 0;
    if (touchRef.current) {
      dx = touchInput.current.move.x;
      dy = touchInput.current.move.y;
    } else {
      const k = keys.current;
      if (k["a"] || k["arrowleft"]) dx -= 1;
      if (k["d"] || k["arrowright"]) dx += 1;
      if (k["w"] || k["arrowup"]) dy -= 1;
      if (k["s"] || k["arrowdown"]) dy += 1;
    }
    const len = Math.hypot(dx, dy);
    if (len > 0.05) {
      dx /= len;
      dy /= len;
    } else {
      const lm = lastMove.current;
      const lml = Math.hypot(lm.x, lm.y);
      if (lml > 0.05) {
        dx = lm.x / lml;
        dy = lm.y / lml;
      } else {
        dx = Math.cos(aimAngle.current);
        dy = Math.sin(aimAngle.current);
      }
    }
    dashReadyRef.current = false;
    dashStepsRef.current = 0;
    setDashReady(false);
    setDashProgress(0);
    dash.current = { x: dx, y: dy, t: 0.18 };
    playTrack("hat");
  }, []);

  /* ---- input ---- */
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      keys.current[k] = true;
      if (e.key.startsWith("Arrow") || [" ", "w", "a", "s", "d", "tab"].includes(k))
        e.preventDefault();
      if (deadRef.current) return;
      if (k === "shift") triggerDash();
      if (k === "1" && quickSlotsRef.current[0]) useConsumable(quickSlotsRef.current[0]);
      if (k === "2" && quickSlotsRef.current[1]) useConsumable(quickSlotsRef.current[1]);
      if (k === "tab" || k === " ") {
        const inCombat = floorRef.current.rooms[roomIdRef.current]?.state === "COMBAT";
        if (!inCombat) setEditorOpen((v) => !v);
      }
      if (k === "i") setInvOpen((v) => !v);
      if (k === "p" || k === "escape") setPaused((v) => !v);
    };
    const up = (e: KeyboardEvent) => {
      keys.current[e.key.toLowerCase()] = false;
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, [triggerDash]);

  /* ---- inventario: usar consumivel, atribuir atalho e reciclar bloco ---- */
  const useConsumable = useCallback(
    (id: ConsumableId) => {
      const cur = consumablesRef.current[id] ?? 0;
      if (cur <= 0) return;
      const next: ConsumableInventory = { ...consumablesRef.current, [id]: cur - 1 };
      if ((next[id] ?? 0) <= 0) delete next[id];
      consumablesRef.current = next;
      setConsumables(next);
      if (id === "heal_cell") {
        setHp((h) => Math.min(h + 1, maxHpRef.current));
      } else if (id === "overdrive_battery") {
        overdriveT.current = 10;
        setOverdriveActive(true);
      } else if (id === "ghost_capsule") {
        grantGhostHp(3, 4);
      } else if (id === "phase_key") {
        shots.current = shots.current.filter((s) => !s.hostile);
        invuln.current = Math.max(invuln.current, 1);
      }
      playTrack("synth");
    },
    [grantGhostHp],
  );

  const assignQuickSlot = useCallback((slotIndex: 0 | 1, id: ConsumableId | null) => {
    setQuickSlots((prev) => {
      const next: [ConsumableId | null, ConsumableId | null] = [prev[0], prev[1]];
      next[slotIndex] = id;
      quickSlotsRef.current = next;
      return next;
    });
  }, []);

  const recycleBlock = useCallback(
    (track: TrackId, variant: Variant, rare: boolean) => {
      if (getBlockCount(blockInvRef.current, track, variant, rare) <= 0) return;
      giveBlock(track, rare, variant, -1);
      addCoins(recycleValue(variant, rare));
      playTrack(track);
    },
    [addCoins, giveBlock],
  );

  /* ---- loja: comprar oferta e re-roll ---- */
  const buyShopOffer = useCallback(
    (offerUid: string) => {
      const stock = shopStocks.current[roomIdRef.current];
      if (!stock) return;
      const offer = stock.offers.find((o) => o.uid === offerUid);
      if (!offer || offer.sold) return;
      if (offer.kind === "consumable" && totalConsumables(consumablesRef.current) >= MAX_CONSUMABLES) {
        setShopMsg(`Mochila de itens cheia (${MAX_CONSUMABLES}/${MAX_CONSUMABLES}).`);
        return;
      }
      if (offer.kind === "bpm" && baseBpmRef.current >= MAX_SHOP_BPM) {
        setShopMsg(`BPM máximo de compra atingido (${MAX_SHOP_BPM} BPM).`);
        return;
      }
      const infCoins = !!cheatsRef.current.CM7;
      if (!infCoins && coinsRef.current < offer.cost) {
        setShopMsg("Notas douradas insuficientes.");
        return;
      }
      offer.sold = true;
      if (!infCoins) addCoins(-offer.cost);
      if (offer.kind === "consumable") {
        const next: ConsumableInventory = {
          ...consumablesRef.current,
          [offer.consumableId]: (consumablesRef.current[offer.consumableId] ?? 0) + 1,
        };
        consumablesRef.current = next;
        setConsumables(next);
      } else if (offer.kind === "block") {
        giveBlock(offer.track, offer.rare, offer.variant, 1);
        recordBlockCollected(offer.track, offer.rare, offer.variant);
      } else if (offer.kind === "relic") {
        setRelics((prev) => {
          const next = { ...prev, [offer.relicId]: (prev[offer.relicId] ?? 0) + 1 };
          relicsRef.current = next;
          return next;
        });
        if (offer.relicId === "synth_heart") {
          setMaxHp((m) => m + 1);
          setHp((h) => h + 1);
        }
      } else if (offer.kind === "bpm") {
        setBpm((b) => Math.min(MAX_SHOP_BPM, b + 10));
      }
      setShopMsg(`Comprado: ${offer.name}`);
      setShopTick((t) => t + 1);
      playTrack("synth");
    },
    [addCoins, giveBlock, recordBlockCollected],
  );

  const rerollShop = useCallback(() => {
    const stock = shopStocks.current[roomIdRef.current];
    if (!stock) return;
    const cost = rerollPrice(floorRef.current.level, stock.rerolls);
    const infCoins = !!cheatsRef.current.CM7;
    if (!infCoins && coinsRef.current < cost) {
      setShopMsg("Notas insuficientes para Re-roll.");
      return;
    }
    if (!infCoins) addCoins(-cost);
    stock.rerolls += 1;
    stock.offers = generateShopOffers(floorRef.current.level, relicsRef.current, baseBpmRef.current);
    setShopMsg("Vitrine atualizada!");
    setShopTick((t) => t + 1);
    playTrack("hat");
  }, [addCoins]);

  const sellShopConsumable = useCallback(
    (id: ConsumableId) => {
      const cur = consumablesRef.current[id] ?? 0;
      if (cur <= 0) return;
      const val = sellConsumableValue(id, floorRef.current.level);
      const next: ConsumableInventory = { ...consumablesRef.current, [id]: cur - 1 };
      if ((next[id] ?? 0) <= 0) delete next[id];
      consumablesRef.current = next;
      setConsumables(next);
      addCoins(val);
      setShopMsg(`Vendido ${getConsumable(id).name} (+${val} ♪)`);
      playTrack("hat");
    },
    [addCoins],
  );

  const sellShopBlock = useCallback(
    (track: TrackId, variant: Variant, rare: boolean) => {
      if (cheatsRef.current.CM1) return;
      if (getBlockCount(blockInvRef.current, track, variant, rare) <= 0) return;
      const val = sellBlockValue(variant, rare);
      giveBlock(track, rare, variant, -1);
      addCoins(val);
      setShopMsg(`Vendido ${track.toUpperCase()} ${blockTag(variant, rare)} (+${val} ♪)`);
      playTrack("hat");
    },
    [addCoins, giveBlock],
  );

  /* ---- sequencer actions: cada bloco dispara seu efeito a partir do personagem ---- */
  const fire = useCallback((trackIndex: number, rare: boolean, variant: Variant = 0) => {
    const track = TRACKS[trackIndex];
    if (!track || frozenRef.current || mutedRef.current) return;
    const cx = player.current.x;
    const cy = player.current.y;
    const a = aimAngle.current;
    const f = { x: Math.cos(a), y: Math.sin(a) };
    const r = room();

    /* Piso Amplificador (2x) x (1 + 15% Pre-Amp ate 4 stacks + 30% Overdrive aditivos) */
    const amp = tileAt(r, cx, cy) === T.AMPLIFIER;
    const preampStacks = Math.min(4, relicsRef.current.preamp ?? 0);
    const dmgBonusMul = 1 + 0.15 * preampStacks + (overdriveT.current > 0 ? 0.3 : 0);
    const dMul = (amp ? 2 : 1) * dmgBonusMul;
    const sMul = amp ? 2 : 1;
    const capBonus = Math.min(3, relicsRef.current.rhythm_capacitor ?? 0);
    const stepDur = 60 / Math.min(MAX_EFFECTIVE_BPM, Math.max(MIN_BPM, bpmRef.current)) / 4 / settingsRef.current.gameSpeed;

    const shoot = (opts: Partial<Shot> & { vx: number; vy: number }) => {
      if (shots.current.length >= 140) return;
      shots.current.push({
        x: cx,
        y: cy,
        life: 2,
        color: rare ? "#ffffff" : track.color,
        r: 6 * sMul,
        dmg: 6 * dMul,
        hostile: false,
        pierce: false,
        hit: new Set<string>(),
        ...opts,
      } as Shot);
    };

    if (track.id === "kick") {
      /* KICK A = Pesado / A+ = Perfurador | B = Sub-Kick / B+ = Ricochete Crescente | C = Explosivo / C+ = Fragmentacao */
      if (variant === 1) {
        for (const off of [-0.07, 0.07])
          shoot({
            vx: Math.cos(a + off) * 420,
            vy: Math.sin(a + off) * 420,
            r: 5 * sMul,
            dmg: 5 * dMul,
            life: rare ? 3.0 : 2.2,
            shape: "diamond",
            bounce: rare ? 5 : 3,
            bounceScale: rare ? 1.3 : 1,
          });
      } else if (variant === 2) {
        shoot({
          vx: f.x * 240,
          vy: f.y * 240,
          r: 10 * sMul,
          dmg: 7 * dMul,
          explode: true,
          fuse: true,
          life: 1.1,
          boomR: 360,
          shape: "circle",
          shatter: rare ? 6 : 0,
        });
      } else {
        shoot({
          vx: f.x * 300,
          vy: f.y * 300,
          r: 8 * sMul,
          dmg: 12 * dMul,
          shape: "square",
          pierce: rare,
          pierceScale: rare ? 1.2 : 1,
        });
      }
      pulse.current = 1;
      return;
    }

    if (track.id === "hat") {
      /* HAT A = Leque / A+ = Rajada de 5 | B = Impulso (Stride + flancos) / B+ = Turbo Fantasma | C = Teleguiado / C+ = Enxame */
      if (variant === 1) {
        hatStrideT.current = rare ? 0.55 : 0.45;
        hatStrideBonus.current = rare ? 1.6 : 1.4;
        for (const off of [-0.55, 0.55]) {
          shoot({
            vx: Math.cos(a + off) * 660,
            vy: Math.sin(a + off) * 660,
            r: 4 * sMul,
            dmg: (rare ? 3.5 : 2.5) * dMul,
            life: 1.0,
            shape: "diamond",
          });
        }
        if (rare) {
          /* Turbo Fantasma: +1 Vida Fantasma no passo + 2 pos-imagens eletricas atras */
          grantGhostHp(1 + capBonus, stepDur);
          const mv = lastMove.current;
          const len = Math.hypot(mv.x, mv.y);
          const dx = len > 0.05 ? mv.x / len : f.x;
          const dy = len > 0.05 ? mv.y / len : f.y;
          for (let i = 1; i <= 2; i++) {
            blasts.current.push({
              x: cx - dx * (i * 26),
              y: cy - dy * (i * 26),
              t: 0,
              hit: new Set(),
              color: "#ffe23d",
              dmg: 3.5 * dMul,
              speed: 160,
              maxT: 0.3,
            });
          }
        }
      } else if (variant === 2) {
        const offsets = rare ? [-0.45, -0.15, 0.15, 0.45] : [-0.25, 0.25];
        const spd = rare ? 540 : 460;
        for (const off of offsets)
          shoot({
            vx: Math.cos(a + off) * spd,
            vy: Math.sin(a + off) * spd,
            r: 4 * sMul,
            dmg: 3 * dMul,
            life: 3,
            homing: rare ? 14 : 9,
            shape: "triangle",
          });
      } else {
        const offsets = rare ? [-0.4, -0.2, 0, 0.2, 0.4] : [-0.25, 0, 0.25];
        const spd = rare ? 840 : 720;
        for (const off of offsets)
          shoot({
            vx: Math.cos(a + off) * spd,
            vy: Math.sin(a + off) * spd,
            r: 3.5 * sMul,
            dmg: (rare ? 2.4 : 2) * dMul,
            life: 1.2,
            shape: "square",
          });
      }
      return;
    }

    if (track.id === "snare") {
      /* SNARE A = Pulso Slow / A+ = Criopulso | B = Escudo / B+ = Contra-Ataque | C = Marca / C+ = Ressonancia */
      if (variant === 1) {
        /* Vida fantasma exatamente enquanto o cursor estiver neste bloco (quebravel por dano massivo) */
        grantGhostHp((rare ? 3 : 2) + capBonus, stepDur, rare ? 14 * dMul : 0);
        return;
      }
      if (variant === 2) {
        blasts.current.push({
          x: cx,
          y: cy,
          t: 0,
          hit: new Set(),
          color: rare ? "#ffffff" : "#8ad8ff",
          dmg: 2 * dMul,
          speed: 220,
          maxT: 0.5,
          markT: rare ? 3.5 : 3.0,
          markBonus: rare ? 0.65 : 0.4,
          markExplode: rare,
        });
        return;
      }
      blasts.current.push({
        x: cx,
        y: cy,
        t: 0,
        hit: new Set(),
        color: rare ? "#ffffff" : "#2ec8ff",
        dmg: 3 * dMul,
        speed: 240,
        maxT: 0.5,
        slow: 2.0,
        freeze: rare ? 0.45 : 0,
      });
      return;
    }

    /* SYNTH A = Poca Sonora / A+ = Poca Expansiva | B = Laser / B+ = Cruz Laser | C = Vamp Bass / C+ = Sifao */
    if (variant === 1) {
      const angles = rare ? [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2] : [0, Math.PI];
      for (const off of angles)
        beams.current.push({
          x: cx,
          y: cy,
          a: a + off,
          t: 0,
          life: Math.max(0.16, stepDur * 1.4),
          dmg: 4 * dMul,
          tick: 0,
          rotSpeed: rare ? 1.4 : 0,
        });
      return;
    }
    if (variant === 2) {
      if (rare) vampPlus.current = 2.5;
      else vamp.current = 2;
      for (const off of [-1, 1])
        shoot({
          vx: Math.cos(a + off * 0.9) * 180,
          vy: Math.sin(a + off * 0.9) * 180,
          r: 5 * sMul,
          dmg: 2 * dMul,
          life: 2.4,
          homing: 4,
          shape: "star",
          color: rare ? "#ffffff" : "#3dff9e",
        });
      return;
    }
    pools.current.push({
      x: cx + f.x * 40,
      y: cy + f.y * 40,
      r: (rare ? 52 : 62) * sMul,
      t: 0,
      life: rare ? 3 : 2,
      dmg: 3 * dMul,
      tick: 0,
      growRate: rare ? 24 : 0,
      burnT: rare ? 2.5 : 0,
    });
  }, [grantGhostHp]);

  /* ---- passo do sequenciador: inimigos SYNC e REACTIVE ---- */
  const handleStep = useCallback((stepIdx: number, firedTracks: Set<TrackId>) => {
    const r = room();
    if (frozenRef.current) return;
    eliteBeatStep.current += 1;
    eliteBeatPulse.current = 1;
    if (r.state !== "COMBAT") return;

    const effBpm = Math.min(MAX_EFFECTIVE_BPM, Math.max(MIN_BPM, bpmRef.current));
    const stepDur = 60 / effBpm / 4 / settingsRef.current.gameSpeed;

    /* Siren (SYNC passo 0 e 8): reseta stacks antes de aplicar o novo pulso de 220px */
    if (stepIdx === 0 || stepIdx === 8) {
      for (const o of r.enemies) {
        o.sirenStacks = 0;
      }
      for (const s of r.enemies) {
        if (s.behavior !== "SIREN_SPEED_AURA" || s.spawnT > 0 || s.stun > 0 || s.hp <= 0) continue;
        s.pulseFx = 1;
        blasts.current.push({
          x: s.x,
          y: s.y,
          t: 0,
          hit: new Set(),
          dmg: 0,
          speed: 400,
          maxT: 0.55,
          color: "#ff8ad8",
        });
        for (const ally of r.enemies) {
          if (ally.uid === s.uid || ally.behavior === "SIREN_SPEED_AURA" || ally.hp <= 0) continue;
          if (Math.hypot(ally.x - s.x, ally.y - s.y) <= 220) {
            ally.sirenStacks = Math.min(2, (ally.sirenStacks ?? 0) + 1);
            ally.sirenBuffT = stepDur * 8.5;
            ally.pulseFx = 0.7;
          }
        }
      }
    }

    const alive = r.enemies.filter(
      (e) => e.behavior !== "INFECTED_SPEAKER_SPAWNER" && e.hp > 0,
    ).length;
    const noCap = !!cheatsRef.current.CM9;
    let budget = noCap
      ? 999
      : Math.max(0, Math.min(MAX_ENEMIES_PER_ROOM, SPAWNER_ACTIVE_LIMIT) - alive);

    for (const e of [...r.enemies]) {
      if (e.spawnT > 0 || e.stun > 0 || e.hp <= 0) continue;
      e.steps += 1;
      const ex = player.current.x - e.x;
      const ey = player.current.y - e.y;
      const dist = Math.hypot(ex, ey) || 1;

      /* Perseguidor Neon (REACTIVE): micro-impulso +35% por 0.15s nos tempos fortes se jogador dispara KICK */
      if (e.behavior === "RUSH_PLAYER" && stepIdx % 4 === 0 && firedTracks.has("kick")) {
        e.rhythmBoostT = 0.15;
      }

      /* Glitch Flutuante (REACTIVE): esquiva lateral curta perpendicular ao jogador quando dispara HAT */
      if (e.behavior === "FLY_IGNORES_CHASMS" && firedTracks.has("hat")) {
        const side = Math.random() < 0.5 ? 1 : -1;
        e.dodgeT = 0.16;
        e.dodgeVx = (-ey / dist) * side * 220;
        e.dodgeVy = (ex / dist) * side * 220;
      }

      /* Siren Curandeira (REACTIVE): rouba ressonancia do SYNTH (-0.25s de cooldown por bloco) */
      if (e.behavior === "SIREN_HEALER" && firedTracks.has("synth")) {
        e.cooldown = Math.max(0.05, e.cooldown - 0.25);
        e.pulseFx = 0.8;
      }

      /* Torre Atiradora (SYNC): carrega nos passos 2,6,10,14 e dispara nos passos 4 e 12 */
      if (e.behavior === "SHOOT_AT_PLAYER_PERIODIC") {
        if (stepIdx === 2 || stepIdx === 6 || stepIdx === 10 || stepIdx === 14) {
          e.chargeGlow = 1;
        } else if (
          (stepIdx === 4 || stepIdx === 12) &&
          dist < 620 &&
          hasLineOfSight(r, e.x, e.y, player.current.x, player.current.y)
        ) {
          shots.current.push({
            x: e.x,
            y: e.y,
            vx: (ex / dist) * 260,
            vy: (ey / dist) * 260,
            life: 2.4,
            color: e.color,
            r: 4.5,
            dmg: e.damage,
            hostile: true,
            pierce: false,
          });
          e.chargeGlow = 0;
        }
      }

      /* Bass-Dropper (SYNC): carrega nos passos 12-15 (< 190px) e explode no passo 0 */
      if (e.behavior === "BASS_DROP_SHOCKWAVE") {
        if (stepIdx >= 12 && stepIdx <= 15) {
          if (dist < 190 || (e.bassChargeSteps ?? 0) > 0) {
            e.bassChargeSteps = stepIdx - 11; // 1..4
            e.chargeGlow = 1;
          }
        } else if (stepIdx === 0) {
          if ((e.bassChargeSteps ?? 0) > 0 || dist < 190) {
            blasts.current.push({
              x: e.x,
              y: e.y,
              t: 0,
              hit: new Set(),
              hostile: true,
              dmg: e.damage,
              speed: 260,
              maxT: 0.6,
              color: "#ff6a00",
            });
          }
          e.bassChargeSteps = 0;
          e.chargeGlow = 0;
        } else {
          e.bassChargeSteps = 0;
        }
      }

      /* Laser-Sniper (SYNC): trava por 6 passos, congela nos 2 finais (6-7 / 14-15) e dispara em 0 e 8 */
      if (e.behavior === "LASER_SNIPER_LOCK") {
        const sub = stepIdx % 8;
        const see = hasLineOfSight(r, e.x, e.y, player.current.x, player.current.y);
        if (!see && !e.lockFrozen) {
          e.lock = null;
          e.lockFrozen = false;
        } else if (sub === 0) {
          if (e.lock) {
            const dx = e.lock.x - e.x;
            const dy = e.lock.y - e.y;
            const d = Math.hypot(dx, dy) || 1;
            shots.current.push({
              x: e.x,
              y: e.y,
              vx: (dx / d) * 900,
              vy: (dy / d) * 900,
              life: 1.4,
              color: "#ff2e5b",
              r: 4,
              dmg: e.damage,
              hostile: true,
              pierce: false,
            });
          }
          e.lock = null;
          e.lockFrozen = false;
        } else if (sub === 6 || sub === 7) {
          if (!e.lock && see) e.lock = { x: player.current.x, y: player.current.y };
          if (e.lock) e.lockFrozen = true;
        } else if (see) {
          e.lock = { x: player.current.x, y: player.current.y };
          e.lockFrozen = false;
        }
      }

      /* Perseguidor Distorcido (SYNC): trava direcao em 6-7 / 14-15 (< 300px) e investe em 8 / 0 */
      if (e.behavior === "DASH_CHARGE") {
        if (stepIdx === 6 || stepIdx === 14) {
          if (dist < 300 && (e.dashT ?? 0) <= 0) {
            e.dashLock = { dx: ex / dist, dy: ey / dist };
          }
        } else if (stepIdx === 7 || stepIdx === 15) {
          if (!e.dashLock && dist < 300 && (e.dashT ?? 0) <= 0) {
            e.dashLock = { dx: ex / dist, dy: ey / dist };
          }
        } else if ((stepIdx === 8 || stepIdx === 0) && e.dashLock) {
          e.dashT = 0.28;
          e.dvx = e.dashLock.dx;
          e.dvy = e.dashLock.dy;
          e.dashLock = null;
          e.hitFlash = 0.12;
        }
      }

      /* Glitch Teleporte (SYNC): marca anel holografico no passo 12 (~90px) e teleporta no passo 0 */
      if (e.behavior === "FLY_TELEPORT_BLINK") {
        if (stepIdx === 12) {
          const ang = Math.random() * Math.PI * 2;
          const spot = safeDropSpot(
            r,
            player.current.x + Math.cos(ang) * 90,
            player.current.y + Math.sin(ang) * 90,
          );
          e.blinkTarget = { x: spot.x, y: spot.y, stepsLeft: 4 };
        } else if (stepIdx >= 13 && stepIdx <= 15 && e.blinkTarget) {
          e.blinkTarget.stepsLeft = 16 - stepIdx;
        } else if (stepIdx === 0 && e.blinkTarget) {
          e.x = e.blinkTarget.x;
          e.y = e.blinkTarget.y;
          clampToRoom(e);
          e.blinkTarget = null;
          e.hitFlash = 0.2;
        }
      }

      /* Pentagono Guardiao (SYNC — Professor do Mix): REVERSE ciclico + 2 lasers + 2 bombas + 2 homing */
      if (e.behavior === "PENTAGON_AMBUSH") {
        if (stepIdx === 0) {
          e.loopCount = (e.loopCount ?? 0) + 1;
          if (e.loopCount % 2 === 0) {
            e.reverseSteps = e.isAmbush ? 8 : 16;
            e.reverseWarn = false;
            e.pulseFx = 1;
          }
        }
        if ((e.reverseSteps ?? 0) > 0) {
          e.reverseSteps = (e.reverseSteps ?? 1) - 1;
        }
        const oddLoop = (e.loopCount ?? 1) % 2 === 1;
        e.reverseWarn = oddLoop && (stepIdx === 14 || stepIdx === 15);
        if (e.reverseWarn) e.chargeGlow = 1;

        /* Passos 0-3 -> disparo no 4: 2 miras laser convergentes (congela no passo 2) */
        if (stepIdx === 0 || stepIdx === 1) {
          const base = Math.atan2(ey, ex);
          const span = Math.max(240, dist + 80);
          e.dualLocks = [
            { x: e.x + Math.cos(base - 0.16) * span, y: e.y + Math.sin(base - 0.16) * span },
            { x: e.x + Math.cos(base + 0.16) * span, y: e.y + Math.sin(base + 0.16) * span },
          ];
          e.lockFrozen = false;
        } else if (stepIdx === 2 || stepIdx === 3) {
          if (e.dualLocks) e.lockFrozen = true;
        } else if (stepIdx === 4 && e.dualLocks) {
          for (const lk of e.dualLocks) {
            const dx = lk.x - e.x;
            const dy = lk.y - e.y;
            const d = Math.hypot(dx, dy) || 1;
            shots.current.push({
              x: e.x,
              y: e.y,
              vx: (dx / d) * 820,
              vy: (dy / d) * 820,
              life: 1.4,
              color: "#ff2e5b",
              r: 3.5,
              dmg: e.damage,
              hostile: true,
              pierce: false,
            });
          }
          e.dualLocks = null;
          e.lockFrozen = false;
        }

        /* Passo 8 -> detonacao no 12: 2 bombas sonoras (raio 64px) */
        if (stepIdx === 8) {
          const base = Math.atan2(ey, ex);
          const b1 = safeDropSpot(
            r,
            player.current.x + Math.cos(base + Math.PI / 2) * 78,
            player.current.y + Math.sin(base + Math.PI / 2) * 78,
          );
          const b2 = safeDropSpot(
            r,
            player.current.x + Math.cos(base - Math.PI / 2) * 78,
            player.current.y + Math.sin(base - Math.PI / 2) * 78,
          );
          e.sonicBombs = [
            { x: b1.x, y: b1.y, stepsLeft: 4 },
            { x: b2.x, y: b2.y, stepsLeft: 4 },
          ];
        } else if (stepIdx >= 9 && stepIdx <= 11 && e.sonicBombs && e.sonicBombs.length > 0) {
          for (const sb of e.sonicBombs) sb.stepsLeft = 12 - stepIdx;
        } else if (stepIdx === 12) {
          if (e.sonicBombs && e.sonicBombs.length > 0) {
            for (const sb of e.sonicBombs) {
              blasts.current.push({
                x: sb.x,
                y: sb.y,
                t: 0,
                hit: new Set(),
                hostile: true,
                dmg: e.damage,
                speed: 256,
                maxT: 0.25,
                color: "#c8ff3d",
              });
            }
            e.sonicBombs = [];
          }
          /* Passo 12: 2 triangulos teleguiados lentos (150 px/s, duracao 12 passos) */
          const base = Math.atan2(ey, ex);
          for (const off of [-0.55, 0.55]) {
            shots.current.push({
              x: e.x,
              y: e.y,
              vx: Math.cos(base + off) * 150,
              vy: Math.sin(base + off) * 150,
              life: stepDur * 12,
              color: "#9dff2e",
              r: 5.5,
              dmg: e.damage,
              hostile: true,
              pierce: false,
              homing: 2.8,
              shape: "triangle",
            });
          }
        }
      }

      /* Prisma Ressonante (SYNC + REACTIVE — Professor da Arena) */
      if (e.behavior === "SEMI_BOSS_PRISM") {
        if (stepIdx === 0) {
          e.loopCount = (e.loopCount ?? 0) + 1;
        }
        /* Leque Prismatico (passos 0 e 8): 5 projeteis triangulares (270 px/s, 0.32 rad) */
        if (stepIdx === 0 || stepIdx === 8) {
          const base = Math.atan2(ey, ex) + (e.prismRotOffset ?? 0);
          for (const off of [-0.64, -0.32, 0, 0.32, 0.64]) {
            shots.current.push({
              x: e.x,
              y: e.y,
              vx: Math.cos(base + off) * 270,
              vy: Math.sin(base + off) * 270,
              life: 2.5,
              color: e.color,
              r: 4.5,
              dmg: e.damage,
              hostile: true,
              pierce: false,
              shape: "triangle",
            });
          }
        }
        /* Pulso de Refracao (telegraph passos 12-15 no loop impar, disparo no passo 0 do loop par) */
        const oddLoop = (e.loopCount ?? 1) % 2 === 1;
        if (oddLoop && stepIdx >= 12 && stepIdx <= 15) {
          e.prismChargeSteps = stepIdx - 11;
          e.chargeGlow = 1;
        } else if (stepIdx === 0 && (e.prismChargeSteps ?? 0) > 0) {
          e.prismChargeSteps = 0;
          blasts.current.push({
            x: e.x,
            y: e.y,
            t: 0,
            hit: new Set(),
            hostile: true,
            dmg: e.damage,
            speed: 250,
            maxT: 0.7,
            color: "#00e5ff",
          });
          /* Pinta 2 tiles de ICE perto do jogador e 1 AMPLIFIER a media distancia do Prisma por 4.5s */
          const ptx = Math.floor(player.current.x / TILE);
          const pty = Math.floor(player.current.y / TILE);
          const iceOffsets: [number, number][] = [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
            [1, 1],
            [-1, -1],
          ];
          let icePainted = 0;
          for (const [ox, oy] of iceOffsets) {
            if (icePainted >= 2) break;
            if (paintTempTile(r, ptx + ox, pty + oy, T.ICE, 4.5)) icePainted += 1;
          }
          const midX = e.x + (ex / dist) * Math.min(130, dist * 0.6);
          const midY = e.y + (ey / dist) * Math.min(130, dist * 0.6);
          paintTempTile(r, Math.floor(midX / TILE), Math.floor(midY / TILE), T.AMPLIFIER, 4.5);
        }
      }

      /* Nucleo Overclock (OFFBEAT + REACTIVE — Professor do Dash e BPM) */
      if (e.behavior === "SEMI_BOSS_CORE") {
        if ((e.exhaustSteps ?? 0) > 0) {
          e.exhaustSteps = (e.exhaustSteps ?? 1) - 1;
        } else if ((e.overclockSteps ?? 0) > 0) {
          e.overclockSteps = (e.overclockSteps ?? 1) - 1;
          /* Estado Overclock: 2 investidas encadeadas nos passos 4 e 12 (telegraph 3 passos antes) */
          if (stepIdx === 1 || stepIdx === 9) {
            e.dashLock = { dx: ex / dist, dy: ey / dist };
          } else if ((stepIdx === 2 || stepIdx === 3 || stepIdx === 10 || stepIdx === 11) && !e.dashLock) {
            e.dashLock = { dx: ex / dist, dy: ey / dist };
          } else if ((stepIdx === 4 || stepIdx === 12) && e.dashLock) {
            e.dashT = 0.3;
            e.dvx = e.dashLock.dx;
            e.dvy = e.dashLock.dy;
            e.dashLock = null;
            e.hitFlash = 0.15;
          }
          if (e.overclockSteps <= 0) {
            /* Entra em Janela de Exaustao por 12 passos */
            e.exhaustSteps = 12;
            e.overclockCharge = 0;
            e.dashLock = null;
            e.dashT = 0;
          }
        } else if (firedTracks.size > 0) {
          e.overclockCharge = Math.min(100, (e.overclockCharge ?? 0) + firedTracks.size * 6);
          if (e.overclockCharge >= 100) {
            e.overclockSteps = 16;
            e.dashTeleT = 0;
            e.dashLock = null;
            e.pulseFx = 1;
          }
        }
      }

      /* Caixa de Som Infectada (SYNC): invoca a cada 8 passos (0 e 8) */
      if (e.behavior === "INFECTED_SPEAKER_SPAWNER" && (stepIdx === 0 || stepIdx === 8)) {
        e.pulseFx = 1;
        const spawned = e.spawned ?? 0;
        if (
          budget > 0 &&
          (noCap || (spawned < SPAWNER_BUDGET && r.enemies.length < MAX_ENEMIES_PER_ROOM))
        ) {
          const hasActiveSiren = r.enemies.some(
            (o) => o.hp > 0 && (o.defId === "siren_support" || o.defId === "siren_healer"),
          );
          let rolledId = rollEnemyId(floorRef.current.level);
          for (
            let tries = 0;
            tries < 8 && hasActiveSiren && (rolledId === "siren_support" || rolledId === "siren_healer");
            tries++
          ) {
            rolledId = rollEnemyId(floorRef.current.level);
          }
          if (hasActiveSiren && (rolledId === "siren_support" || rolledId === "siren_healer")) {
            rolledId = "chaser_neon";
          }
          const def = getDef(rolledId);
          const lvl = floorRef.current.level;
          const mult = getEnemyMultiplier(cheatsRef.current);
          const hp = Math.max(1, Math.round(scaledHp(def.hpBase, lvl) * mult));
          const ang = Math.random() * Math.PI * 2;
          const size =
            def.id === "bass_dropper" || def.id === "bass_dropper_quake"
              ? 36
              : def.variant
                ? 30
                : 26;
          const spot = safeDropSpot(r, e.x + Math.cos(ang) * 46, e.y + Math.sin(ang) * 46);
          budget -= 1;
          e.spawned = spawned + 1;
          r.enemies.push({
            uid: `s${Math.random().toString(36).slice(2, 9)}`,
            defId: def.id,
            x: spot.x,
            y: spot.y,
            hp,
            maxHp: hp,
            damage: Math.max(1, Math.round(scaledDamage(def.damageBase, lvl) * mult)),
            speed: def.speed * 26 * scaledSpeedMult(lvl) * mult,
            behavior: def.behavior,
            color: def.color,
            size,
            cooldown: def.fireRate ?? 1.6,
            spawnT: 0.5,
            hitFlash: 0,
            spikeT: 0,
            stun: 0,
            steps: 0,
            lock: null,
            vamp: 0,
            spawned: 0,
          });
        }
      }
    }
  }, []);

  const toggleFullscreen = useCallback(() => {
    const doc = document as Document & { webkitFullscreenElement?: Element; webkitExitFullscreen?: () => Promise<void> };
    const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> };
    const active = !!(doc.fullscreenElement || doc.webkitFullscreenElement);
    if (active) {
      void (doc.exitFullscreen?.() ?? doc.webkitExitFullscreen?.())?.catch(() => {});
    } else {
      void (el.requestFullscreen?.({ navigationUI: "hide" }) ?? el.webkitRequestFullscreen?.())?.catch(() => {});
    }
  }, []);

  useEffect(() => {
    const syncFs = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element };
      setIsFullscreen(!!(doc.fullscreenElement || doc.webkitFullscreenElement));
    };
    document.addEventListener("fullscreenchange", syncFs);
    document.addEventListener("webkitfullscreenchange", syncFs);
    return () => {
      document.removeEventListener("fullscreenchange", syncFs);
      document.removeEventListener("webkitfullscreenchange", syncFs);
    };
  }, []);

  /* ---- desbloqueia Web Audio e tenta tela cheia no primeiro toque no celular ---- */
  useEffect(() => {
    const unlock = () => {
      const ac = getAudio();
      if (ac.state === "suspended") void ac.resume();
      if (touchRef.current && !autoFsTried.current) {
        autoFsTried.current = true;
        const doc = document as Document & { webkitFullscreenElement?: Element };
        const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> };
        if (!doc.fullscreenElement && !doc.webkitFullscreenElement) {
          void (el.requestFullscreen?.({ navigationUI: "hide" }) ?? el.webkitRequestFullscreen?.())?.catch(() => {});
        }
      }
    };
    window.addEventListener("pointerdown", unlock, { passive: true });
    window.addEventListener("touchstart", unlock, { passive: true });
    window.addEventListener("keydown", unlock, { passive: true });
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("touchstart", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  /* ---- audio clock ---- */
  useEffect(() => {
    if (!running || paused || mapOpen || invOpen || shopOpen || bossIntro || dead || transition)
      return;
    const ac = getAudio();
    const effectiveBpm = clampEffectiveBpm(bpm, bpmMod, overdriveActive);
    const stepDur = 60 / effectiveBpm / 4 / settings.gameSpeed;
    let next = ac.currentTime + 0.06;
    let step = 0;
    let raf = 0;
    const timers = new Set<number>();

    const tick = () => {
      /* Se o navegador ainda bloqueou autoplay, aguarda o primeiro gesto sem travar no passo 0 */
      if (ac.state !== "running") {
        next = ac.currentTime + 0.05;
        raf = requestAnimationFrame(tick);
        return;
      }
      /* Se a aba voltou do background, ressincroniza para nao disparar rajada acumulada */
      if (next < ac.currentTime - 0.5) {
        next = ac.currentTime + 0.05;
      }
      while (next < ac.currentTime + 0.12) {
        const s = ((step % STEPS) + STEPS) % STEPS;
        const when = next;
        if (!mutedRef.current) {
          patternRef.current.forEach((row, t) => {
            const track = TRACKS[t];
            const cellA = row[s];
            if (cellA && track) playTrack(track.id, when, cellA.variant);
          });
        }
        const id = window.setTimeout(
          () => {
            timers.delete(id);
            setCurrentStep(s);
            if (!dashReadyRef.current) {
              dashStepsRef.current = Math.min(STEPS, dashStepsRef.current + 1);
              if (dashStepsRef.current >= STEPS) {
                dashReadyRef.current = true;
                setDashReady(true);
                setDashProgress(1);
              } else {
                setDashProgress(dashStepsRef.current / STEPS);
              }
            }
            const firedTracks = new Set<TrackId>();
            if (!mutedRef.current) {
              patternRef.current.forEach((row, t) => {
                const cell = row[s];
                const tr = TRACKS[t];
                if (cell && tr) {
                  firedTracks.add(tr.id);
                  fire(t, cell.rare, cell.variant);
                }
              });
            }
            handleStep(s, firedTracks);
          },
          Math.max(0, (when - ac.currentTime) * 1000),
        );
        timers.add(id);
        next += stepDur;
        step = (step + (reverseRef.current ? -1 : 1) + STEPS) % STEPS;
      }
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => {
      cancelAnimationFrame(raf);
      timers.forEach((id) => clearTimeout(id));
      timers.clear();
      setCurrentStep(-1);
    };
  }, [
    running,
    fire,
    handleStep,
    bpm,
    bpmMod,
    overdriveActive,
    paused,
    mapOpen,
    invOpen,
    shopOpen,
    bossIntro,
    dead,
    transition,
    settings.gameSpeed,
  ]);

  /* ---- simulation + render ---- */
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let raf = 0;
    let last = performance.now();

    const loop = (now: number) => {
      try {
      const rawDt = Math.min(Math.max(0, (now - last) / 1000), 0.05) * settingsRef.current.gameSpeed;
      last = now;
      const frozen = frozenRef.current;
      const dt = frozen ? 0 : rawDt;
      const r = room();
      if (!r) return;
      const touch = touchRef.current;
      const ti = touchInput.current;

      /* Auto-recuperacao caso coordenadas fiquem invalidas ou fora da arena */
      if (
        !Number.isFinite(player.current.x) ||
        !Number.isFinite(player.current.y) ||
        player.current.x < 0 ||
        player.current.x > W ||
        player.current.y < 0 ||
        player.current.y > H
      ) {
        player.current = safeDropSpot(r, W / 2, H / 2);
        dash.current = { x: 0, y: 0, t: 0 };
      }
      if (!Number.isFinite(aimAngle.current)) aimAngle.current = 0;
      if (!Number.isFinite(aimVel.current)) aimVel.current = 0;

      /* aim: mouse (desktop) or right analog stick (touch), with rotational inertia */
      {
        const target = touch
          ? ti.aimActive
            ? Math.atan2(ti.aim.y, ti.aim.x)
            : aimAngle.current
          : Math.atan2(mouse.current.y - player.current.y, mouse.current.x - player.current.x);
        let diff = target - aimAngle.current;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        aimVel.current += diff * 110 * dt;
        aimVel.current *= Math.pow(0.02, dt);
        aimAngle.current += aimVel.current * dt;
      }

      /* continuous touch fire, cadenced by the active BPM */
      if (touch && ti.aimActive && !frozen) {
        fireCd.current -= dt;
        if (fireCd.current <= 0) {
          fireCd.current = 60 / bpmRef.current / 2;
          fire(2, false);
        }
      }

      /* movement */
      const k = keys.current;
      let dx = 0;
      let dy = 0;
      if (!frozen) {
        if (touch) {
          dx = ti.move.x;
          dy = ti.move.y;
        } else {
          if (k["a"] || k["arrowleft"]) dx -= 1;
          if (k["d"] || k["arrowright"]) dx += 1;
          if (k["w"] || k["arrowup"]) dy -= 1;
          if (k["s"] || k["arrowdown"]) dy += 1;
        }
      }
      if (dx || dy) {
        const l0 = Math.hypot(dx, dy);
        lastMove.current = { x: dx / l0, y: dy / l0 };
      }
      /* Dash ativo: impulso direcional rapido que nao atravessa paredes/objetos nem inimigos */
      const isDashing = dash.current.t > 0;
      if (isDashing && !frozen) {
        dash.current.t = Math.max(0, dash.current.t - dt);
        dx = dash.current.x * 3.6;
        dy = dash.current.y * 3.6;
      }
      if (!frozen) {
        hatStrideT.current = Math.max(0, hatStrideT.current - dt);
        eliteBeatPulse.current = Math.max(0, eliteBeatPulse.current - dt * 5);
      }
      if (dx || dy) {
        const len = Math.hypot(dx, dy);
        if (len > 0.0001) {
          const boost = isDashing ? 3.6 : Math.min(1, len);
          dx = (dx / len) * boost;
          dy = (dy / len) * boost;
          const bootsMul = 1 + 0.15 * Math.min(3, relicsRef.current.synth_boots ?? 0);
          const strideMul = hatStrideT.current > 0 ? hatStrideBonus.current : 1;
          const moveMul = isDashing
            ? 1
            : (chillT.current > 0 ? 0.55 : 1) *
              (boostT.current > 0 ? 1.45 : 1) *
              bootsMul *
              strideMul;
          const half = SIZE / 2 - 3;
          const totalDx = dx * SPEED * moveMul * dt;
          const totalDy = dy * SPEED * moveMul * dt;
          /* Sub-steps de no maximo 6px: impede atravessar paredes/objetos e testa colisao com inimigos no dash */
          const subSteps = Math.max(1, Math.ceil(Math.hypot(totalDx, totalDy) / 6));
          const stepX = totalDx / subSteps;
          const stepY = totalDy / subSteps;
          for (let i = 0; i < subSteps; i++) {
            const tryX = Math.min(Math.max(player.current.x + stepX, half), W - half);
            const tryY = Math.min(Math.max(player.current.y + stepY, half), H - half);
            const canX =
              !solidFor(r, tryX + Math.sign(stepX) * half, player.current.y + half * 0.6) &&
              !solidFor(r, tryX + Math.sign(stepX) * half, player.current.y - half * 0.6);
            const canY =
              !solidFor(r, player.current.x + half * 0.6, tryY + Math.sign(stepY) * half) &&
              !solidFor(r, player.current.x - half * 0.6, tryY + Math.sign(stepY) * half);
            const nextX = canX ? tryX : player.current.x;
            const nextY = canY ? tryY : player.current.y;

            /* Se der dash contra um inimigo: para imediatamente e toma 1 hit */
            if (isDashing) {
              const bumped = r.enemies.find(
                (e) =>
                  e.spawnT <= 0 &&
                  e.hp > 0 &&
                  Math.hypot(nextX - e.x, nextY - e.y) < e.size / 2 + SIZE / 2 - 2,
              );
              if (bumped) {
                dash.current.t = 0;
                damagePlayer(1);
                break;
              }
            }
            player.current.x = nextX;
            player.current.y = nextY;
          }
        }
      }

      if (!frozen) {
        /* spikes */
        const under = tileAt(r, player.current.x, player.current.y);

        const dashingNow = dash.current.t > 0;

        /* Plataformas de BPM: aceleram / desaceleram a musica */
        const targetMod = under === T.BPM_UP ? 20 : under === T.BPM_DOWN ? -20 : 0;
        if (targetMod !== bpmModRef.current) {
          bpmModRef.current = targetMod;
          setBpmMod(targetMod);
        }

        /* Chao Reverso ou Pentagono Guardiao (REVERSE ciclico): inverte o sentido do beat */
        const bossReverse = r.enemies.some(
          (e) =>
            e.behavior === "PENTAGON_AMBUSH" &&
            e.spawnT <= 0 &&
            e.hp > 0 &&
            (e.reverseSteps ?? 0) > 0,
        );
        const wantRev = (!dashingNow && under === T.REVERSE) || bossReverse;
        if (wantRev !== reverseRef.current) {
          reverseRef.current = wantRev;
          setReverseBeat(wantRev);
        }

        /* Chao de Estatica (Mute) ou contato com Caixa de Som Infectada: silencia disparos do Mix */
        const touchingSpeaker = r.enemies.some(
          (e) =>
            e.behavior === "INFECTED_SPEAKER_SPAWNER" &&
            e.spawnT <= 0 &&
            e.hp > 0 &&
            Math.hypot(player.current.x - e.x, player.current.y - e.y) <
              e.size / 2 + SIZE / 2 + 8,
        );
        const wantMute = (!dashingNow && under === T.MUTE) || touchingSpeaker;
        if (wantMute !== mutedRef.current) {
          mutedRef.current = wantMute;
          setMutedBeat(wantMute);
        }

        /* Reverte tiles temporarios criados por inimigos (ex: Bass-Quake) */
        if (tempTiles.current.length > 0) {
          tempTiles.current = tempTiles.current.filter((tt) => {
            tt.t -= dt;
            if (tt.t <= 0) {
              const targetRoom = floorRef.current.rooms[tt.roomId];
              if (targetRoom?.tiles[tt.ty]) targetRoom.tiles[tt.ty]![tt.tx] = tt.prev;
              return false;
            }
            return true;
          });
        }

        /* Bateria Overdrive timer */
        if (overdriveT.current > 0) {
          overdriveT.current = Math.max(0, overdriveT.current - dt);
          if (overdriveT.current <= 0) setOverdriveActive(false);
        }

        const hasSole = (relicsRef.current.insulated_sole ?? 0) > 0;

        /* Espinhos: ignorados no trajeto do Dash, mas aplicam se parar em cima */
        if (!dashingNow && under === T.SPIKE) {
          spikeT.current += dt;
          if (spikeT.current >= (hasSole ? 0.45 : 0.2)) {
            spikeT.current = -0.6;
            damagePlayer(1);
          }
        } else {
          spikeT.current = 0;
        }

        /* Chao Congelado: ignorado no trajeto do Dash */
        if (!dashingNow && under === T.ICE) chillT.current = hasSole ? 2.5 : 5;
        else chillT.current = Math.max(0, chillT.current - dt);

        /* Chao de Impulso: velocidade (+45%) por 3s mesmo apos sair do tile */
        if (under === T.BOOST) boostT.current = 3;
        else boostT.current = Math.max(0, boostT.current - dt);

        /* Chao Acido: ignorado no trajeto do Dash */
        if (!dashingNow && under === T.ACID) acidT.current = hasSole ? 2 : 4;
        if (acidT.current > 0) {
          acidT.current = Math.max(0, acidT.current - dt);
          acidTick.current += dt;
          if (acidTick.current >= 1.2) {
            acidTick.current = 0;
            damagePlayer(1);
          }
        } else {
          acidTick.current = 0;
        }

        /* portal (com breve protecao apos derrota do boss para nao teleportar antes dos drops) */
        if (under === T.PORTAL && performance.now() >= portalReadyAt.current) {
          goToFloor(floorRef.current.level + 1);
          return;
        }

        /* room transitions through doors */
        if (under === T.DOOR && !r.doors.some((d) => d.locked)) {
          let dir: Dir | null = null;
          if (player.current.y < TILE) dir = "NORTH";
          else if (player.current.y > H - TILE) dir = "SOUTH";
          else if (player.current.x < TILE) dir = "WEST";
          else if (player.current.x > W - TILE) dir = "EAST";
          if (dir) {
            const d = dirDelta(dir);
            const nid = key(r.gridX + d.dx, r.gridY + d.dy);
            const nextRoom = floorRef.current.rooms[nid];
            if (nextRoom) {
              roomPickups.current[r.id] = pickups.current;
              roomIdRef.current = nid;
              setRoomId(nid);
              const back = opposite(dir);
              player.current = {
                x: back === "WEST" ? TILE * 1.6 : back === "EAST" ? W - TILE * 1.6 : W / 2,
                y: back === "NORTH" ? TILE * 1.6 : back === "SOUTH" ? H - TILE * 1.6 : H / 2,
              };
              dash.current = { x: 0, y: 0, t: 0 };
              shots.current = [];
              pools.current = [];
              beams.current = [];
              blasts.current = [];
              pickups.current = roomPickups.current[nid] ?? [];
              enterRoom(nextRoom);
              return;
            }
          }
        }
      }

      /* pickups (com leve magnetismo; 3x raio com Ima de Notas) */
      if (!frozen) {
        let coinsGained = 0;
        const magRadius = (relicsRef.current.note_magnet ?? 0) > 0 ? 168 : 56;
        pickups.current = pickups.current.filter((p) => {
          const dx = player.current.x - p.x;
          const dy = player.current.y - p.y;
          const dist = Math.hypot(dx, dy);
          if (p.kind === "coin" && dist < magRadius && dist > 1) {
            const pull = Math.min(dist, (magRadius > 100 ? 320 : 220) * dt);
            p.x += (dx / dist) * pull;
            p.y += (dy / dist) * pull;
          }
          if (Math.hypot(player.current.x - p.x, player.current.y - p.y) < 28) {
            if (p.kind === "coin") coinsGained += 1;
            else if (p.track) {
              const bRare = p.rare ?? false;
              const bVar = p.variant ?? 0;
              giveBlock(p.track, bRare, bVar, 1);
              recordBlockCollected(p.track, bRare, bVar);
              playTrack(p.track);
            }
            return false;
          }
          return true;
        });
        if (coinsGained > 0) addCoins(coinsGained);
      }

      /* Loja: abre vitrine ao encostar no balcao */
      if (!frozen) {
        if (r.type === "SHOP") {
          const nearShop = Math.hypot(player.current.x - W / 2, player.current.y - (H / 2 - 20)) < 48;
          if (nearShop && !shopNear.current) {
            shopNear.current = true;
            ensureShopStock(r);
            setShopMsg(null);
            setShopOpen(true);
            setShopTick((t) => t + 1);
          }
          if (!nearShop) shopNear.current = false;
        } else shopNear.current = false;

        /* Forja: abre ao encostar no altar (semi-rara) */
        if (r.type === "FORGE") {
          const near2 = Math.hypot(player.current.x - W / 2, player.current.y - (H / 2 - 20)) < 46;
          if (near2 && !forgeNear.current) {
            forgeNear.current = true;
            setForgeMsg(null);
            setForgeOpen(true);
          }
          if (!near2) forgeNear.current = false;
        } else forgeNear.current = false;

        /* Sala de Desafio: encostar no altar inicia 2 ondas de Elites */
        if (r.type === "CHALLENGE" && (r.challengeWave ?? 0) === 0) {
          const nearChal =
            Math.hypot(player.current.x - W / 2, player.current.y - (H / 2 - 20)) < 44;
          if (nearChal) {
            r.challengeWave = 1;
            r.state = "COMBAT";
            r.doors.forEach((d) => (d.locked = true));
            setRoomState("COMBAT");
            const count = 3 + Math.min(2, Math.floor(floorRef.current.level / 4));
            r.enemies = spawnEliteWave(
              r,
              floorRef.current.level,
              count,
              getEnemyMultiplier(cheatsRef.current),
              0,
            );
            setRewardBanner("DESAFIO ELITE — ONDA 1/2!");
            window.setTimeout(() => setRewardBanner(null), 2200);
            playTrack("kick");
          }
        }
      }

      /* enemies */
      const cur = room();
      if (!frozen) {
        /** inimigos gerados neste frame (divisao do boss redondo) */
        const born: Enemy[] = [];

        for (const e of cur.enemies) {
          if (e.spawnT > 0) {
            e.spawnT -= dt;
            continue;
          }
          e.hitFlash = Math.max(0, e.hitFlash - dt);
          e.vamp = Math.max(0, e.vamp - dt);
          if ((e.chargeGlow ?? 0) > 0) e.chargeGlow = Math.max(0, (e.chargeGlow ?? 0) - dt * 3.5);
          if ((e.pulseFx ?? 0) > 0) e.pulseFx = Math.max(0, (e.pulseFx ?? 0) - dt * 2.5);
          if ((e.rhythmBoostT ?? 0) > 0) e.rhythmBoostT = Math.max(0, (e.rhythmBoostT ?? 0) - dt);
          if ((e.sirenBuffT ?? 0) > 0) {
            e.sirenBuffT = Math.max(0, (e.sirenBuffT ?? 0) - dt);
            if (e.sirenBuffT <= 0) e.sirenStacks = 0;
          }
          if (e.stun > 0) {
            e.stun -= dt;
            continue;
          }
          if ((e.ccImmuneT ?? 0) > 0) {
            e.ccImmuneT = Math.max(0, (e.ccImmuneT ?? 0) - dt);
          }
          const flying = e.behavior === "FLY_IGNORES_CHASMS" || e.behavior === "FLY_TELEPORT_BLINK";
          if (!flying) {
            const eTile = tileAt(cur, e.x, e.y);
            if (eTile === T.ICE) e.chillT = 5;
            if (eTile === T.BOOST) e.boostT = 3;
            if (eTile === T.ACID) e.acidT = 4;
            if (eTile === T.SPIKE) {
              e.spikeT += dt;
              if (e.spikeT >= 0.8) {
                e.spikeT = 0;
                e.hp -= 1;
                e.hitFlash = 0.12;
              }
            } else {
              e.spikeT = 0;
            }
          }
          if ((e.chillT ?? 0) > 0) e.chillT = Math.max(0, (e.chillT ?? 0) - dt);
          if ((e.slowT ?? 0) > 0) {
            e.slowT = Math.max(0, (e.slowT ?? 0) - dt);
            if (e.slowT <= 0) delete e.slowMul;
          }
          if ((e.boostT ?? 0) > 0) e.boostT = Math.max(0, (e.boostT ?? 0) - dt);
          if ((e.markT ?? 0) > 0) {
            e.markT = Math.max(0, (e.markT ?? 0) - dt);
            if (e.markT <= 0) {
              e.markBonus = 0;
              e.markExplode = false;
            }
          }
          if ((e.burnT ?? 0) > 0) {
            e.burnT = Math.max(0, (e.burnT ?? 0) - dt);
            e.burnTick = (e.burnTick ?? 0) + dt;
            if (e.burnTick >= 0.5) {
              e.burnTick = 0;
              e.hp -= 1.5;
              e.hitFlash = 0.08;
            }
          } else {
            e.burnTick = 0;
          }
          if ((e.acidT ?? 0) > 0) {
            e.acidT = Math.max(0, (e.acidT ?? 0) - dt);
            e.acidTick = (e.acidTick ?? 0) + dt;
            if (e.acidTick >= 1.0) {
              e.acidTick = 0;
              e.hp -= 2;
              e.hitFlash = 0.12;
            }
          } else {
            e.acidTick = 0;
          }
          const eStatusMul =
            ((e.chillT ?? 0) > 0 ? 0.55 : 1) *
            ((e.slowT ?? 0) > 0 ? (e.slowMul ?? 0.75) : 1) *
            ((e.boostT ?? 0) > 0 ? 1.45 : 1) *
            ((e.rhythmBoostT ?? 0) > 0 ? 1.35 : 1) *
            ((e.exhaustSteps ?? 0) > 0 ? 0.36 : e.dashLock ? 0.25 : 1);
          const sirenMul =
            (e.sirenBuffT ?? 0) > 0 ? 1 + Math.min(0.5, (e.sirenStacks ?? 0) * 0.25) : 1;
          const spd = (e.behavior === "SIREN_SPEED_AURA" ? 1 : sirenMul) * eStatusMul;
          const ex = player.current.x - e.x;
          const ey = player.current.y - e.y;
          const dist = Math.hypot(ex, ey) || 1;

          /* Glitch Flutuante (REACTIVE): aplica deslocamento lateral curto quando jogador dispara HAT */
          if ((e.dodgeT ?? 0) > 0) {
            e.dodgeT = Math.max(0, (e.dodgeT ?? 0) - dt);
            const dnx = e.x + (e.dodgeVx ?? 0) * dt;
            const dny = e.y + (e.dodgeVy ?? 0) * dt;
            if (!enemyBlocked(cur, dnx, e.y, flying, e.size)) e.x = dnx;
            if (!enemyBlocked(cur, e.x, dny, flying, e.size)) e.y = dny;
            clampToRoom(e);
          }

          if (e.behavior === "SEMI_BOSS_PRISM") {
            /* Prisma Ressonante: mantem distancia media (150-240px) orbitando o jogador */
            const radial = dist < 150 ? -0.85 : dist > 240 ? 0.85 : 0;
            const tangX = -ey / dist;
            const tangY = ex / dist;
            const vx = (ex / dist) * radial + tangX * 0.75;
            const vy = (ey / dist) * radial + tangY * 0.75;
            const vlen = Math.hypot(vx, vy) || 1;
            const nx = e.x + (vx / vlen) * e.speed * spd * dt;
            const ny = e.y + (vy / vlen) * e.speed * spd * dt;
            if (!enemyBlocked(cur, nx, e.y, false, e.size)) e.x = nx;
            if (!enemyBlocked(cur, e.x, ny, false, e.size)) e.y = ny;
          } else if (
            e.behavior === "RUSH_PLAYER" ||
            flying ||
            e.behavior === "BOSS_PATTERN_WAVES_AND_PROJECTILES" ||
            e.behavior === "BASS_DROP_SHOCKWAVE" ||
            e.behavior === "SIREN_SPEED_AURA" ||
            e.behavior === "DASH_CHARGE" ||
            e.behavior === "SIREN_HEALER" ||
            e.behavior === "BASS_QUAKE_DOUBLE" ||
            e.behavior === "BOSS_TRI_SPIRAL" ||
            e.behavior === "PENTAGON_AMBUSH" ||
            e.behavior === "SEMI_BOSS_CORE" ||
            e.behavior === "BIG_BOSS_OMEGA"
          ) {
            const nx = e.x + (ex / dist) * e.speed * spd * dt;
            const ny = e.y + (ey / dist) * e.speed * spd * dt;
            if (!enemyBlocked(cur, nx, e.y, flying, e.size)) e.x = nx;
            if (!enemyBlocked(cur, e.x, ny, flying, e.size)) e.y = ny;
          }
          clampToRoom(e);

          /* Atualiza orientacao de triangulos perseguidores e rastro neon */
          const eDef = getDef(e.defId);
          if (
            eDef.shape === "triangle" &&
            e.behavior !== "BOSS_TRI_SPIRAL" &&
            e.behavior !== "SEMI_BOSS_PRISM"
          ) {
            e.ang = Math.atan2(ey, ex);
          }
          if (eDef.trail) {
            const pts = e.trailPts ?? [];
            const lastPt = pts[pts.length - 1];
            if (!lastPt || Math.hypot(e.x - lastPt.x, e.y - lastPt.y) >= 7) {
              pts.push({ x: e.x, y: e.y, rot: e.ang ?? 0 });
              if (pts.length > 6) pts.shift();
              e.trailPts = pts;
            }
          }

          /* ---------- boss redondo: ricochete acelerando + divisao ---------- */
          if (e.behavior === "BOSS_BOUNCE_SPLIT") {
            e.bspeed = Math.min(620, (e.bspeed ?? 150) + dt * 26);
            const vx = e.dvx ?? 1;
            const vy = e.dvy ?? 0;
            const nx = e.x + vx * e.bspeed * dt;
            const ny = e.y + vy * e.bspeed * dt;
            if (!enemyBlocked(cur, nx, e.y, true, e.size)) e.x = nx;
            else e.dvx = -vx;
            if (!enemyBlocked(cur, e.x, ny, true, e.size)) e.y = ny;
            else e.dvy = -vy;
            clampToRoom(e);

            /* rastro de tiros no ricochete */
            e.cooldown = Math.max(-1, e.cooldown - dt);
            if (e.cooldown <= 0) {
              e.cooldown = 1.1;
              for (let i = 0; i < 6; i++)
                shots.current.push({
                  x: e.x,
                  y: e.y,
                  vx: Math.cos((i / 6) * Math.PI * 2) * 180,
                  vy: Math.sin((i / 6) * Math.PI * 2) * 180,
                  life: 2.4,
                  color: e.color,
                  r: 5,
                  dmg: e.damage,
                  hostile: true,
                  pierce: false,
                  shape: "circle",
                });
            }

            /* metade da vida: 2 corpos; um quarto: 4 corpos */
            if (e.hp > 0 && e.hp <= e.maxHp / 2 && (e.splits ?? 0) < 2) {
              const gen = (e.splits ?? 0) + 1;
              e.maxHp = Math.max(8, Math.round(e.maxHp / 4));
              e.hp = Math.max(4, Math.round(e.hp / 2));
              e.size = Math.max(22, Math.round(e.size * 0.68));
              e.splits = gen;
              const a2 = Math.atan2(e.dvy ?? 0, e.dvx ?? 1) + Math.PI / 2;
              e.dvx = Math.cos(a2);
              e.dvy = Math.sin(a2);
              born.push({
                ...e,
                uid: `b${Math.random().toString(36).slice(2, 9)}`,
                dvx: Math.cos(a2 + Math.PI),
                dvy: Math.sin(a2 + Math.PI),
                bspeed: (e.bspeed ?? 150) * 1.15,
                hitFlash: 0.2,
                cooldown: 0.6,
              });
            }
          }

          /* ---------- boss triangular: espiral continua pelas 3 pontas ---------- */
          if (e.behavior === "BOSS_TRI_SPIRAL") {
            const frac = e.hp / Math.max(1, e.maxHp);
            const spin = 1.5 + (1 - frac) * 2.2;
            e.ang = (e.ang ?? 0) + spin * dt;
            e.cooldown = Math.max(-0.3, e.cooldown - dt);
            if (e.cooldown <= 0) {
              e.cooldown = frac < 0.4 ? 0.09 : 0.14;
              for (let i = 0; i < 3; i++) {
                const ang = (e.ang ?? 0) + (i / 3) * Math.PI * 2;
                shots.current.push({
                  x: e.x + Math.cos(ang) * e.size * 0.6,
                  y: e.y + Math.sin(ang) * e.size * 0.6,
                  vx: Math.cos(ang) * 250,
                  vy: Math.sin(ang) * 250,
                  life: 3,
                  color: e.color,
                  r: 4.5,
                  dmg: e.damage,
                  hostile: true,
                  pierce: false,
                  shape: "triangle",
                });
              }
            }
          }

          /* ---------- semi-boss: Prisma Ressonante (rotacao visual; ataques em handleStep) ---------- */
          if (e.behavior === "SEMI_BOSS_PRISM") {
            e.ang = (e.ang ?? 0) + dt * 1.8;
          }

          /* ---------- semi-boss: Nucleo Overclock (OFFBEAT 2.0s + Overclock 16 passos + Exaustao 12 passos) ---------- */
          if (e.behavior === "SEMI_BOSS_CORE") {
            if ((e.dashT ?? 0) > 0) {
              e.dashT = Math.max(0, (e.dashT ?? 0) - dt);
              const nx = e.x + (e.dvx ?? 0) * 440 * dt;
              const ny = e.y + (e.dvy ?? 0) * 440 * dt;
              const hitX = enemyBlocked(cur, nx, e.y, false, e.size);
              const hitY = enemyBlocked(cur, e.x, ny, false, e.size);
              if (!hitX) e.x = nx;
              if (!hitY) e.y = ny;
              if ((e.overclockSteps ?? 0) > 0) {
                paintTempTile(cur, Math.floor(e.x / TILE), Math.floor(e.y / TILE), T.BPM_UP, 3.0);
              }
              if (hitX || hitY) {
                /* Colidiu com parede/ROCK/PILLAR: libera anel radial de 8 projeteis (200 px/s) */
                e.dashT = 0;
                for (let i = 0; i < 8; i++) {
                  const ang = (i / 8) * Math.PI * 2;
                  shots.current.push({
                    x: e.x,
                    y: e.y,
                    vx: Math.cos(ang) * 200,
                    vy: Math.sin(ang) * 200,
                    life: 2.5,
                    color: e.color,
                    r: 5,
                    dmg: e.damage,
                    hostile: true,
                    pierce: false,
                    shape: "circle",
                  });
                }
              }
              clampToRoom(e);
            } else if ((e.exhaustSteps ?? 0) <= 0 && (e.overclockSteps ?? 0) <= 0) {
              /* Estado normal (OFFBEAT): telegraph 0.55s -> investida 440 px/s por 0.30s a cada 2.0s */
              if ((e.dashTeleT ?? 0) > 0) {
                e.dashTeleT = (e.dashTeleT ?? 0) - dt;
                if (e.dashTeleT <= 0 && e.dashLock) {
                  e.dashT = 0.3;
                  e.dvx = e.dashLock.dx;
                  e.dvy = e.dashLock.dy;
                  e.dashLock = null;
                  e.hitFlash = 0.15;
                }
              } else {
                e.cooldown = Math.max(-0.4, e.cooldown - dt);
                if (e.cooldown <= 0) {
                  e.cooldown = 2.0;
                  e.dashTeleT = 0.55;
                  e.dashLock = { dx: ex / dist, dy: ey / dist };
                }
              }
            }
          }

          /* ---------- big boss (a cada 15 andares): Omega Sintetizador ---------- */
          if (e.behavior === "BIG_BOSS_OMEGA") {
            e.ang = (e.ang ?? 0) + dt * 1.4;
            e.cooldown = Math.max(-0.4, e.cooldown - dt);
            if (e.cooldown <= 0) {
              const frac = e.hp / Math.max(1, e.maxHp);
              const phase = frac > 0.66 ? 0 : frac > 0.33 ? 1 : 2;
              e.cooldown = phase === 2 ? 0.65 : phase === 1 ? 0.85 : 1.05;
              const pat = (e.spawned ?? 0) % 4;
              e.spawned = (e.spawned ?? 0) + 1;
              const toP = Math.atan2(ey, ex);
              if (pat === 0) {
                const n = 12 + phase * 4;
                for (let i = 0; i < n; i++) {
                  const ang = (i / n) * Math.PI * 2 + (e.ang ?? 0);
                  shots.current.push({
                    x: e.x,
                    y: e.y,
                    vx: Math.cos(ang) * (220 + phase * 30),
                    vy: Math.sin(ang) * (220 + phase * 30),
                    life: 2.8,
                    color: "#ff3df0",
                    r: 5,
                    dmg: e.damage,
                    hostile: true,
                    pierce: false,
                    shape: "diamond",
                  });
                }
              } else if (pat === 1) {
                for (let i = -2; i <= 2; i++)
                  shots.current.push({
                    x: e.x,
                    y: e.y,
                    vx: Math.cos(toP + i * 0.22) * 340,
                    vy: Math.sin(toP + i * 0.22) * 340,
                    life: 2.5,
                    color: "#2ec8ff",
                    r: 4.5,
                    dmg: e.damage,
                    hostile: true,
                    pierce: false,
                    shape: "triangle",
                  });
              } else if (pat === 2) {
                blasts.current.push({
                  x: e.x,
                  y: e.y,
                  t: 0,
                  hit: new Set(),
                  hostile: true,
                  dmg: e.damage,
                  speed: 310 + phase * 50,
                  maxT: 0.75,
                  color: "#ffe23d",
                });
              } else {
                for (const off of [-0.55, 0, 0.55])
                  shots.current.push({
                    x: e.x,
                    y: e.y,
                    vx: Math.cos(toP + off) * 160,
                    vy: Math.sin(toP + off) * 160,
                    life: 3.4,
                    color: "#3dff9e",
                    r: 5.5,
                    dmg: e.damage,
                    hostile: true,
                    pierce: false,
                    homing: 3,
                    shape: "star",
                  });
              }
            }
          }

          /* ---------- pentagono guardiao (rotacao visual; coreografia SYNC em handleStep) ---------- */
          if (e.behavior === "PENTAGON_AMBUSH") {
            e.ang = (e.ang ?? 0) + dt * ((e.reverseSteps ?? 0) > 0 ? -2.2 : 1.2);
          }

          /* ---------- variantes elite ---------- */
          if (e.behavior === "DASH_CHARGE") {
            /* Perseguidor Distorcido (SYNC): investida disparada nos passos 8 / 0 a 500 px/s por 0.28s */
            if ((e.dashT ?? 0) > 0) {
              e.dashT = Math.max(0, (e.dashT ?? 0) - dt);
              const nx = e.x + (e.dvx ?? 0) * 500 * dt;
              const ny = e.y + (e.dvy ?? 0) * 500 * dt;
              if (!enemyBlocked(cur, nx, e.y, false, e.size)) e.x = nx;
              else e.dashT = 0;
              if (!enemyBlocked(cur, e.x, ny, false, e.size)) e.y = ny;
              else e.dashT = 0;
              clampToRoom(e);
            }
          }

          if (e.behavior === "SHOOT_SPREAD_BURST") {
            /* Torre Tripla (OFFBEAT): timer 2.2s, leque -0.28/0/+0.28 a 280 px/s; 4o tiro se BPM >= 160 */
            if ((e.delayedShotT ?? 0) > 0) {
              e.delayedShotT = (e.delayedShotT ?? 0) - dt;
              if (e.delayedShotT <= 0) {
                const ang = e.delayedShotAng ?? Math.atan2(ey, ex);
                shots.current.push({
                  x: e.x,
                  y: e.y,
                  vx: Math.cos(ang) * 280,
                  vy: Math.sin(ang) * 280,
                  life: 2.4,
                  color: "#ffffff",
                  r: 4.5,
                  dmg: e.damage,
                  hostile: true,
                  pierce: false,
                });
                delete e.delayedShotT;
              }
            }
            e.cooldown = Math.max(-0.5, e.cooldown - dt);
            if (e.cooldown <= 0) {
              e.cooldown = getDef(e.defId).fireRate ?? 2.2;
              if (dist < 620 && hasLineOfSight(cur, e.x, e.y, player.current.x, player.current.y)) {
                const base = Math.atan2(ey, ex);
                for (const off of [-0.28, 0, 0.28])
                  shots.current.push({
                    x: e.x,
                    y: e.y,
                    vx: Math.cos(base + off) * 280,
                    vy: Math.sin(base + off) * 280,
                    life: 2.4,
                    color: e.color,
                    r: 4,
                    dmg: e.damage,
                    hostile: true,
                    pierce: false,
                  });
                if (bpmRef.current >= 160) {
                  e.delayedShotT = 0.25;
                  e.delayedShotAng = base;
                }
              }
            }
          }

          /* Glitch Teleporte (SYNC): teleporte migrado para handleStep (passo 12 -> passo 0) */

          if (e.behavior === "SIREN_HEALER") {
            /* Siren Curandeira (REACTIVE): cura aliados (+12% HP em 170px) a cada 3.2s (-0.25s por SYNTH) */
            e.cooldown = Math.max(-0.5, e.cooldown - dt);
            if (e.cooldown <= 0) {
              e.cooldown = getDef(e.defId).fireRate ?? 3.2;
              let healed = false;
              for (const o of cur.enemies) {
                if (o.uid === e.uid || o.behavior === "SIREN_HEALER" || o.hp <= 0 || o.hp >= o.maxHp) continue;
                if (Math.hypot(o.x - e.x, o.y - e.y) < 170) {
                  o.hp = Math.min(o.maxHp, o.hp + Math.ceil(o.maxHp * 0.12));
                  healed = true;
                }
              }
              if (healed)
                blasts.current.push({
                  x: e.x,
                  y: e.y,
                  t: 0,
                  hit: new Set(),
                  dmg: 0,
                  speed: 210,
                  maxT: 0.55,
                  color: "#ff5fa8",
                });
            }
          }

          if (e.behavior === "BASS_QUAKE_DOUBLE") {
            /* Bass-Quake (OFFBEAT): 3.0s, <240px -> 2 ondas (310 e 165 px/s) + 4 tiles cardeais BPM_DOWN/ICE por 4s */
            e.cooldown = Math.max(-0.5, e.cooldown - dt);
            if (e.cooldown <= 0) {
              e.cooldown = getDef(e.defId).fireRate ?? 3.0;
              if (dist < 240) {
                blasts.current.push({
                  x: e.x,
                  y: e.y,
                  t: 0,
                  hit: new Set(),
                  hostile: true,
                  dmg: e.damage,
                  speed: 310,
                  maxT: 0.6,
                  color: "#ff9500",
                });
                blasts.current.push({
                  x: e.x,
                  y: e.y,
                  t: 0,
                  hit: new Set(),
                  hostile: true,
                  dmg: e.damage,
                  speed: 165,
                  maxT: 0.95,
                  color: "#ffbd55",
                });
                const ctxTile = Math.floor(e.x / TILE);
                const ctyTile = Math.floor(e.y / TILE);
                const newTile = floorRef.current.level % 2 === 0 ? T.ICE : T.BPM_DOWN;
                const dirs: [number, number][] = [
                  [1, 0],
                  [-1, 0],
                  [0, 1],
                  [0, -1],
                ];
                for (const [ox, oy] of dirs) {
                  const tx = ctxTile + ox;
                  const ty = ctyTile + oy;
                  if (tx <= 0 || ty <= 0 || tx >= ROOM_W - 1 || ty >= ROOM_H - 1) continue;
                  const existing = tempTiles.current.find(
                    (tt) => tt.roomId === cur.id && tt.tx === tx && tt.ty === ty,
                  );
                  if (existing) {
                    existing.t = 4.0;
                    cur.tiles[ty]![tx] = newTile;
                  } else if (cur.tiles[ty]?.[tx] === T.FLOOR) {
                    tempTiles.current.push({
                      roomId: cur.id,
                      tx,
                      ty,
                      prev: T.FLOOR,
                      t: 4.0,
                    });
                    cur.tiles[ty]![tx] = newTile;
                  }
                }
              }
            }
          }

          /* Torre Atiradora (SYNC) disparando em handleStep (passos 4 e 12); aqui fica apenas o Boss Maestro */
          if (e.behavior === "BOSS_PATTERN_WAVES_AND_PROJECTILES") {
            const boss = true;
            e.cooldown = Math.max(-0.5, e.cooldown - dt);
            const canSee = true;
            if (e.cooldown <= 0) {
              /* recarrega sempre, mesmo sem tiro: evita rajadas infinitas */
              if (!boss) e.cooldown = getDef(e.defId).fireRate ?? 2;
              if (!canSee && !boss) {
                /* sem linha de visao apenas espera o proximo ciclo */
              } else if (boss) {
                /* O Maestro Subwoofer: 3 fases, padroes encadeados */
                const frac = e.hp / Math.max(1, e.maxHp);
                const phase = frac > 0.66 ? 0 : frac > 0.33 ? 1 : 2;
                const pat = (e.spawned ?? 0) % 4;
                e.spawned = (e.spawned ?? 0) + 1;
                e.cooldown = phase === 2 ? 0.75 : phase === 1 ? 1.0 : 1.3;
                const bshot = (ang: number, spd: number, extra: Partial<Shot> = {}) =>
                  shots.current.push({
                    x: e.x,
                    y: e.y,
                    vx: Math.cos(ang) * spd,
                    vy: Math.sin(ang) * spd,
                    life: 2.6,
                    color: e.color,
                    r: 5,
                    dmg: e.damage,
                    hostile: true,
                    pierce: false,
                    ...extra,
                  } as Shot);
                const toPlayer = Math.atan2(ey, ex);

                if (pat === 0) {
                  /* anel radial giratorio (mais denso nas fases finais) */
                  const n = 10 + phase * 6;
                  const rot = (e.spawned * 0.21) % (Math.PI * 2);
                  for (let i = 0; i < n; i++) bshot((i / n) * Math.PI * 2 + rot, 200 + phase * 30);
                } else if (pat === 1) {
                  /* rajada mirada em leque rapido */
                  const spread = 0.18;
                  const arms = 3 + phase;
                  for (let i = 0; i < arms; i++)
                    bshot(toPlayer + (i - (arms - 1) / 2) * spread, 340 + phase * 40, { r: 4.5 });
                  if (phase >= 1)
                    for (let i = 0; i < 2; i++)
                      bshot(toPlayer + (i ? 0.5 : -0.5), 260, { r: 4, homing: 2.5, life: 3 });
                } else if (pat === 2) {
                  /* espiral dupla */
                  const rot = e.spawned * 0.6;
                  for (let arm = 0; arm < 2 + phase; arm++) {
                    const base = rot + (arm / (2 + phase)) * Math.PI * 2;
                    for (let i = 0; i < 4; i++) bshot(base + i * 0.16, 210 + i * 40);
                  }
                } else {
                  /* onda de choque + parede de sub-bass */
                  blasts.current.push({
                    x: e.x,
                    y: e.y,
                    t: 0,
                    hit: new Set(),
                    hostile: true,
                    dmg: e.damage,
                    speed: 300 + phase * 60,
                    maxT: 0.75,
                    color: e.color,
                  });
                  const n = 8 + phase * 4;
                  for (let i = 0; i < n; i++)
                    bshot(toPlayer - 0.7 + (i / (n - 1)) * 1.4, 190 + phase * 40, { r: 6 });
                  if (phase === 2)
                    for (let i = 0; i < 12; i++)
                      bshot((i / 12) * Math.PI * 2 + 0.26, 150, { life: 3.2 });
                }
              } else {
                shots.current.push({
                  x: e.x,
                  y: e.y,
                  vx: (ex / dist) * 260,
                  vy: (ey / dist) * 260,
                  life: 2.4,
                  color: e.color,
                  r: 4.5,
                  dmg: e.damage,
                  hostile: true,
                  pierce: false,
                });
              }
            }
          }

          /* Bass-Dropper (SYNC): onda de choque disparada em handleStep (passos 12-15 -> passo 0) */

          if (tileAt(cur, e.x, e.y) === T.SPIKE && !flying) {
            e.spikeT += dt;
            if (e.spikeT >= 1.5) {
              e.spikeT = 0;
              e.hp -= 1;
              e.hitFlash = 0.15;
            }
          }

          if (
            e.behavior !== "INFECTED_SPEAKER_SPAWNER" &&
            e.behavior !== "LASER_SNIPER_LOCK" &&
            dist < e.size / 2 + SIZE / 2 &&
            shield.current <= 0
          )
            damagePlayer(e.damage);
        }

        if (born.length && (cheatsRef.current.CM9 || cur.enemies.length < MAX_ENEMIES_PER_ROOM + 4))
          cur.enemies.push(...born);

        /* shots */
        shots.current = shots.current.filter((s) => {
          /* Homing Hat: curva a rota para o inimigo mais proximo */
          if (s.homing) {
            let best: { x: number; y: number } | null = null;
            let bd = Infinity;
            if (s.hostile) {
              best = player.current;
              bd = Math.hypot(player.current.x - s.x, player.current.y - s.y);
            } else {
              for (const e of cur.enemies) {
                if (e.spawnT > 0) continue;
                const d = Math.hypot(e.x - s.x, e.y - s.y);
                if (d < bd) {
                  bd = d;
                  best = e;
                }
              }
            }
            if (best) {
              const sp = Math.hypot(s.vx, s.vy) || 1;
              const tx = (best.x - s.x) / (bd || 1);
              const ty = (best.y - s.y) / (bd || 1);
              const nvx = s.vx / sp + tx * s.homing * dt;
              const nvy = s.vy / sp + ty * s.homing * dt;
              const nl = Math.hypot(nvx, nvy) || 1;
              s.vx = (nvx / nl) * sp;
              s.vy = (nvy / nl) * sp;
            }
          }
          s.x += s.vx * dt;
          s.y += s.vy * dt;
          s.life -= dt;
          if (s.life <= 0) {
            if (s.explode) {
              blasts.current.push({
                x: s.x,
                y: s.y,
                t: 0,
                hit: new Set(),
                hostile: s.hostile,
                dmg: s.dmg * 1.5,
                speed: s.boomR ?? 300,
                maxT: 0.4,
                color: s.color,
              });
              if (s.shatter && s.shatter > 0) {
                for (let i = 0; i < s.shatter; i++) {
                  const ang = (i / s.shatter) * Math.PI * 2;
                  shots.current.push({
                    x: s.x,
                    y: s.y,
                    vx: Math.cos(ang) * 380,
                    vy: Math.sin(ang) * 380,
                    life: 0.7,
                    color: "#ffffff",
                    r: 4,
                    dmg: 4,
                    hostile: false,
                    pierce: false,
                    shape: "diamond",
                    hit: new Set<string>(),
                  });
                }
              }
            }
            return false;
          }
          if (blocksShot(cur, s.x, s.y)) {
            /* Sub-Kick / Ricochete Crescente: ricochete nas paredes */
            if (s.bounce && s.bounce > 0) {
              s.bounce -= 1;
              const bx = blocksShot(cur, s.x + Math.sign(s.vx) * 6, s.y - s.vy * dt);
              if (bx) s.vx *= -1;
              else s.vy *= -1;
              if (s.bounceScale && s.bounceScale > 1) {
                s.dmg *= s.bounceScale;
                s.vx *= Math.min(1.18, s.bounceScale);
                s.vy *= Math.min(1.18, s.bounceScale);
              }
              s.x -= s.vx * dt;
              s.y -= s.vy * dt;
              if (!s.hostile) hitPillar(cur, s.x, s.y, s.explode ? s.dmg + 20 : s.dmg);
              s.hit = new Set<string>();
              return true;
            }
            if (!s.hostile) hitPillar(cur, s.x, s.y, s.explode ? s.dmg + 20 : s.dmg);
            if (s.explode) {
              blasts.current.push({
                x: s.x,
                y: s.y,
                t: 0,
                hit: new Set(),
                hostile: s.hostile,
                dmg: s.dmg * 1.5,
                speed: s.boomR ?? 300,
                maxT: 0.4,
                color: s.color,
              });
              if (s.shatter && s.shatter > 0) {
                for (let i = 0; i < s.shatter; i++) {
                  const ang = (i / s.shatter) * Math.PI * 2;
                  shots.current.push({
                    x: s.x,
                    y: s.y,
                    vx: Math.cos(ang) * 380,
                    vy: Math.sin(ang) * 380,
                    life: 0.7,
                    color: "#ffffff",
                    r: 4,
                    dmg: 4,
                    hostile: false,
                    pierce: false,
                    shape: "diamond",
                    hit: new Set<string>(),
                  });
                }
              }
            }
            return false;
          }
          if (s.hostile) {
            if (
              shield.current <= 0 &&
              dash.current.t <= 0 &&
              Math.hypot(s.x - player.current.x, s.y - player.current.y) < SIZE / 2 + s.r
            ) {
              damagePlayer(s.dmg);
              return false;
            }
          } else {
            for (const e of cur.enemies) {
              if (e.spawnT > 0) continue;
              if (s.hit?.has(e.uid)) continue;
              if (Math.hypot(s.x - e.x, s.y - e.y) < e.size / 2 + s.r) {
                const markMul = (e.markT ?? 0) > 0 ? 1 + (e.markBonus ?? 0) : 1;
                const exhMul = (e.exhaustSteps ?? 0) > 0 ? 1.35 : 1;
                e.hp -= s.dmg * markMul * exhMul;
                e.hitFlash = 0.15;
                if (s.slow) applyEnemySlow(e, s.slow);
                if (s.freeze) applyEnemyFreeze(e, s.freeze);
                if (s.explode) {
                  blasts.current.push({
                    x: s.x,
                    y: s.y,
                    t: 0,
                    hit: new Set(),
                    hostile: s.hostile,
                    dmg: s.dmg * 1.5,
                    speed: s.boomR ?? 300,
                    maxT: 0.4,
                    color: s.color,
                  });
                  if (s.shatter && s.shatter > 0) {
                    for (let i = 0; i < s.shatter; i++) {
                      const ang = (i / s.shatter) * Math.PI * 2;
                      shots.current.push({
                        x: s.x,
                        y: s.y,
                        vx: Math.cos(ang) * 380,
                        vy: Math.sin(ang) * 380,
                        life: 0.7,
                        color: "#ffffff",
                        r: 4,
                        dmg: 4,
                        hostile: false,
                        pierce: false,
                        shape: "diamond",
                        hit: new Set<string>(),
                      });
                    }
                  }
                  return false;
                }
                if (!s.pierce) return false;
                if (s.pierceScale && s.pierceScale > 1) s.dmg *= s.pierceScale;
                s.hit?.add(e.uid);
              }
            }
          }
          return true;
        });

        /* blasts */
        blasts.current = blasts.current.filter((b) => {
          b.t += dt;
          const speed = b.speed ?? 260;
          const maxT = b.maxT ?? 0.45;
          const rad = b.t * speed;
          if (b.hostile) {
            if (
              !b.hit.has("player") &&
              shield.current <= 0 &&
              dash.current.t <= 0 &&
              Math.hypot(player.current.x - b.x, player.current.y - b.y) < rad
            ) {
              b.hit.add("player");
              damagePlayer(b.dmg ?? 1);
            }
          } else {
            for (const e of cur.enemies) {
              if (e.spawnT > 0 || b.hit.has(e.uid)) continue;
              if (Math.hypot(e.x - b.x, e.y - b.y) < rad) {
                b.hit.add(e.uid);
                const markMul = (e.markT ?? 0) > 0 ? 1 + (e.markBonus ?? 0) : 1;
                const exhMul = (e.exhaustSteps ?? 0) > 0 ? 1.35 : 1;
                e.hp -= (b.dmg ?? 4) * markMul * exhMul;
                e.hitFlash = 0.15;
                /* Prisma Ressonante (REACTIVE): gira eixo em +45deg ao receber explosao (Kick C/C+) */
                if (e.behavior === "SEMI_BOSS_PRISM" && (b.dmg ?? 0) >= 6) {
                  e.prismRotOffset = ((e.prismRotOffset ?? 0) + Math.PI / 4) % (Math.PI * 2);
                  e.chargeGlow = 1;
                }
                if (b.slow) applyEnemySlow(e, b.slow);
                if (b.freeze) applyEnemyFreeze(e, b.freeze);
                if (b.markT) {
                  applyEnemyMark(e, b.markT, b.markBonus ?? 0.4, !!b.markExplode);
                }
              }
            }
          }
          return b.t < maxT;
        });

        /* pocas de som (Synth A / A+ expansiva com burn residual) */
        pools.current = pools.current.filter((pl) => {
          pl.t += dt;
          if (pl.growRate) pl.r += pl.growRate * dt;
          pl.tick += dt;
          if (pl.tick >= 0.25) {
            pl.tick = 0;
            for (const e of cur.enemies) {
              if (e.spawnT > 0) continue;
              if (Math.hypot(e.x - pl.x, e.y - pl.y) < pl.r + e.size / 2) {
                const markMul = (e.markT ?? 0) > 0 ? 1 + (e.markBonus ?? 0) : 1;
                const exhMul = (e.exhaustSteps ?? 0) > 0 ? 1.35 : 1;
                e.hp -= pl.dmg * markMul * exhMul;
                e.hitFlash = 0.1;
                if (e.behavior === "SEMI_BOSS_PRISM") {
                  e.prismRotOffset = ((e.prismRotOffset ?? 0) + Math.PI / 4) % (Math.PI * 2);
                  e.chargeGlow = 1;
                }
                if (vamp.current > 0 || vampPlus.current > 0) e.vamp = 1.2;
                if (pl.burnT) e.burnT = Math.max(e.burnT ?? 0, pl.burnT);
              }
            }
          }
          return pl.t < pl.life;
        });

        /* feixes laser continuos (Synth B / B+ Cruz giratoria) */
        beams.current = beams.current.filter((bm) => {
          bm.t += dt;
          if (bm.rotSpeed) bm.a += bm.rotSpeed * dt;
          bm.tick += dt;
          if (bm.tick >= 0.12) {
            bm.tick = 0;
            const dirx = Math.cos(bm.a);
            const diry = Math.sin(bm.a);
            for (let d = 12; d < 1200; d += 12) {
              const bx = bm.x + dirx * d;
              const by = bm.y + diry * d;
              if (blocksShot(cur, bx, by)) {
                hitPillar(cur, bx, by, bm.dmg);
                break;
              }
              for (const e of cur.enemies) {
                if (e.spawnT > 0) continue;
                if (Math.hypot(e.x - bx, e.y - by) < e.size / 2 + 8) {
                  const markMul = (e.markT ?? 0) > 0 ? 1 + (e.markBonus ?? 0) : 1;
                  const exhMul = (e.exhaustSteps ?? 0) > 0 ? 1.35 : 1;
                  e.hp -= bm.dmg * markMul * exhMul;
                  e.hitFlash = 0.1;
                  if (e.behavior === "SEMI_BOSS_PRISM") {
                    e.prismRotOffset = ((e.prismRotOffset ?? 0) + Math.PI / 4) % (Math.PI * 2);
                    e.chargeGlow = 1;
                  }
                  if (vamp.current > 0 || vampPlus.current > 0) e.vamp = 1.2;
                }
              }
            }
          }
          return bm.t < bm.life;
        });

        vamp.current = Math.max(0, vamp.current - dt);
        vampPlus.current = Math.max(0, vampPlus.current - dt);

        /* Vida fantasma expira exatamente quando o cursor do BPM sai do bloco */
        if (ghostTimerRef.current > 0) {
          ghostTimerRef.current = Math.max(0, ghostTimerRef.current - dt);
          if (ghostTimerRef.current <= 0 && ghostHpRef.current > 0) {
            ghostHpRef.current = 0;
            ghostCounterRef.current = 0;
            setGhostHp(0);
          }
        }

        /* deaths + coins + room clear */
        const dying = cur.enemies.filter((e) => e.hp <= 0);
        if (dying.length) {
          for (const e of dying) {
            /* Snare C+ (Ressonancia): inimigo marcado explode em cadeia espalhando a marca */
            if (e.markExplode && (e.markT ?? 0) > 0) {
              blasts.current.push({
                x: e.x,
                y: e.y,
                t: 0,
                hit: new Set([e.uid]),
                color: "#8ad8ff",
                dmg: 8,
                speed: 240,
                maxT: 0.4,
                markT: 3.0,
                markBonus: 0.65,
                markExplode: true,
              });
            }
            /* Synth C (Vamp Bass 10%) / Synth C+ (Sifao 25%, converte excesso em +3 moedas) */
            const isSiphon = vampPlus.current > 0;
            const healChance = isSiphon ? 0.25 : e.vamp > 0 || vamp.current > 0 ? 0.1 : 0;
            if (healChance > 0 && Math.random() < healChance) {
              if (isSiphon && hpRef.current >= maxHpRef.current) {
                addCoins(3);
              } else {
                setHp((h) => Math.min(h + 1, maxHpRef.current));
              }
            }
            const bonusCoin =
              (relicsRef.current.note_magnet ?? 0) > 0 && Math.random() < 0.25 ? 1 : 0;
            const n = (e.size > 40 ? 12 : 1 + Math.floor(Math.random() * 3)) + bonusCoin;
            for (let i = 0; i < n; i++) {
              const spot = safeDropSpot(
                cur,
                e.x + (Math.random() - 0.5) * 30,
                e.y + (Math.random() - 0.5) * 30,
              );
              pickups.current.push({ x: spot.x, y: spot.y, kind: "coin", color: "#ffe23d" });
            }
          }
          runKillsRef.current += dying.length;
          setKills((v) => v + dying.length);
          cur.enemies = cur.enemies.filter((e) => e.hp > 0);
          if (cur.enemies.length === 0 && cur.state === "COMBAT") {
            if (cur.type === "CHALLENGE" && cur.challengeWave === 1) {
              cur.challengeWave = 2;
              const count = 4 + Math.min(2, Math.floor(floorRef.current.level / 3));
              cur.enemies = spawnEliteWave(
                cur,
                floorRef.current.level,
                count,
                getEnemyMultiplier(cheatsRef.current),
                0,
              );
              setRewardBanner("DESAFIO ELITE — ONDA 2/2!");
              window.setTimeout(() => setRewardBanner(null), 2200);
              playTrack("snare");
            } else if (cur.type === "CHALLENGE" && cur.challengeWave === 2) {
              cur.challengeWave = 3;
              clearRoom(cur, true);
            } else if (cur.type === "NORMAL" && !cur.ambushed && Math.random() < AMBUSH_CHANCE) {
              cur.ambushed = true;
              const ang = Math.random() * Math.PI * 2;
              const spot = safeDropSpot(
                cur,
                player.current.x + Math.cos(ang) * 200,
                player.current.y + Math.sin(ang) * 200,
              );
              const mult = getEnemyMultiplier(cheatsRef.current);
              const amb = makeEnemy(
                "pentagon_ambusher",
                spot.x,
                spot.y,
                floorRef.current.level,
                false,
                mult,
              );
              amb.isAmbush = true;
              amb.hp = Math.max(1, Math.round(scaledHp(85, floorRef.current.level) * mult));
              amb.maxHp = amb.hp;
              amb.spawnT = 1;
              cur.enemies.push(amb);
              glitch.current = 0.6;
            } else clearRoom(cur);
          }
        }

        shield.current = Math.max(0, shield.current - dt);
        pulse.current = Math.max(0, pulse.current - dt * 3);
        invuln.current = Math.max(0, invuln.current - dt);
      }

      /* ---------------- draw ---------------- */
      ctx.save();
      if (deadRef.current) {
        ctx.translate((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6);
      }
      ctx.fillStyle = "#0d0f18";
      ctx.fillRect(-20, -20, W + 40, H + 40);

      for (let y = 0; y < ROOM_H; y++) {
        for (let x = 0; x < ROOM_W; x++) {
          const id = cur.tiles[y]![x]!;
          const px = x * TILE;
          const py = y * TILE;
          ctx.fillStyle = TILE_PROPS[id]?.color ?? "#12141f";
          ctx.fillRect(px, py, TILE, TILE);
          ctx.strokeStyle = "rgba(46,200,255,0.06)";
          ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);

          if (id === T.WALL) {
            ctx.save();
            ctx.strokeStyle = "rgba(46,200,255,0.5)";
            ctx.shadowBlur = 8;
            ctx.shadowColor = "#2ec8ff";
            ctx.strokeRect(px + 2.5, py + 2.5, TILE - 5, TILE - 5);
            ctx.restore();
          } else if (id === T.SECRET_WALL) {
            ctx.save();
            ctx.strokeStyle = "rgba(46,200,255,0.5)";
            ctx.shadowBlur = 8;
            ctx.shadowColor = "#2ec8ff";
            ctx.strokeRect(px + 2.5, py + 2.5, TILE - 5, TILE - 5);
            /* Rachaduras sutis em neon roxo/ciano indicando passagem secreta */
            ctx.globalAlpha = 0.4 + Math.sin(now / 320) * 0.25;
            ctx.strokeStyle = "#b14dff";
            ctx.shadowColor = "#b14dff";
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(px + 8, py + 8);
            ctx.lineTo(px + 18, py + 19);
            ctx.lineTo(px + 13, py + 28);
            ctx.lineTo(px + 30, py + 32);
            ctx.moveTo(px + 18, py + 19);
            ctx.lineTo(px + 31, py + 12);
            ctx.stroke();
            ctx.restore();
          } else if (id === T.ROCK) {
            ctx.save();
            ctx.fillStyle = "#b14dff";
            ctx.shadowBlur = 10;
            ctx.shadowColor = "#b14dff";
            ctx.fillRect(px + 8, py + 8, TILE - 16, TILE - 16);
            ctx.restore();
          } else if (id === T.CHASM) {
            ctx.strokeStyle = "rgba(177,77,255,0.25)";
            ctx.strokeRect(px + 4.5, py + 4.5, TILE - 9, TILE - 9);
          } else if (id === T.SPIKE) {
            ctx.save();
            ctx.fillStyle = "#ff2e5b";
            ctx.shadowBlur = 8;
            ctx.shadowColor = "#ff2e5b";
            for (let i = 0; i < 3; i++) {
              ctx.beginPath();
              ctx.moveTo(px + 8 + i * 9, py + TILE - 9);
              ctx.lineTo(px + 12 + i * 9, py + 10);
              ctx.lineTo(px + 16 + i * 9, py + TILE - 9);
              ctx.fill();
            }
            ctx.restore();
          } else if (id === T.PILLAR) {
            ctx.save();
            ctx.fillStyle = "#4a5a8f";
            ctx.shadowBlur = 12;
            ctx.shadowColor = "#7aa2ff";
            ctx.fillRect(px + 3, py + 3, TILE - 6, TILE - 6);
            const hpLeft = (cur.pillars[`${x},${y}`] ?? PILLAR_HP) / PILLAR_HP;
            ctx.fillStyle = "#0d0f18";
            ctx.fillRect(px + 6, py + TILE - 9, TILE - 12, 3);
            ctx.fillStyle = "#7aa2ff";
            ctx.fillRect(px + 6, py + TILE - 9, (TILE - 12) * hpLeft, 3);
            ctx.restore();
          } else if (
            id === T.BPM_UP ||
            id === T.BPM_DOWN ||
            id === T.AMPLIFIER ||
            id === T.ICE ||
            id === T.ACID ||
            id === T.MUTE ||
            id === T.BOOST ||
            id === T.REVERSE
          ) {
            const col =
              id === T.BPM_UP
                ? "#ff2e5b"
                : id === T.BPM_DOWN
                  ? "#2ec8ff"
                  : id === T.AMPLIFIER
                    ? "#b14dff"
                    : id === T.ICE
                      ? "#66e0ff"
                      : id === T.ACID
                        ? "#3dff9e"
                        : id === T.MUTE
                          ? "#94a3b8"
                          : id === T.BOOST
                            ? "#ffe23d"
                            : "#ff3df0";
            const sym =
              id === T.BPM_UP
                ? "+"
                : id === T.BPM_DOWN
                  ? "-"
                  : id === T.AMPLIFIER
                    ? "x2"
                    : id === T.ICE
                      ? "❄"
                      : id === T.ACID
                        ? "☣"
                        : id === T.MUTE
                          ? "✕"
                          : id === T.BOOST
                            ? "»"
                            : "◄";
            ctx.save();
            ctx.globalAlpha = 0.35 + Math.sin(now / 260) * 0.15;
            ctx.strokeStyle = col;
            ctx.shadowBlur = 12;
            ctx.shadowColor = col;
            ctx.lineWidth = 2;
            ctx.strokeRect(px + 4.5, py + 4.5, TILE - 9, TILE - 9);
            ctx.globalAlpha = 0.88;
            ctx.fillStyle = col;
            ctx.font = "9px 'Press Start 2P', monospace";
            ctx.textAlign = "center";
            ctx.fillText(sym, px + TILE / 2, py + TILE / 2 + 4);
            ctx.restore();
          } else if (id === T.DOOR) {
            const locked = cur.doors.some((d) => d.locked);
            ctx.save();
            ctx.fillStyle = locked ? "#ff2e5b" : "#3dff9e";
            ctx.shadowBlur = 14;
            ctx.shadowColor = locked ? "#ff2e5b" : "#3dff9e";
            ctx.globalAlpha = locked ? 0.85 : 0.5;
            ctx.fillRect(px + 3, py + 3, TILE - 6, TILE - 6);
            ctx.restore();
          } else if (id === T.PORTAL) {
            ctx.save();
            ctx.strokeStyle = "#3dff9e";
            ctx.shadowBlur = 20;
            ctx.shadowColor = "#3dff9e";
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(px + TILE / 2, py + TILE / 2, 14 + Math.sin(now / 200) * 3, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }
        }
      }

      /* loja: balcao interativo */
      if (cur.type === "SHOP") {
        const sx = W / 2;
        const sy = H / 2 - 20;
        ctx.save();
        ctx.shadowBlur = 22;
        ctx.shadowColor = "#3dff9e";
        ctx.strokeStyle = "#3dff9e";
        ctx.lineWidth = 3;
        ctx.strokeRect(sx - 28, sy - 18, 56, 36);
        ctx.globalAlpha = 0.5 + Math.sin(now / 200) * 0.25;
        ctx.fillStyle = "#3dff9e";
        ctx.fillRect(sx - 14, sy - 8, 28, 16);
        ctx.globalAlpha = 1;
        ctx.font = "8px 'Press Start 2P', monospace";
        ctx.textAlign = "center";
        ctx.fillStyle = "#3dff9e";
        ctx.fillText("$ LOJA", sx, sy - 28);
        ctx.fillStyle = "#ffe23d";
        ctx.font = "6px 'Press Start 2P', monospace";
        ctx.fillText("ENCOSTE P/ ABRIR", sx, sy + 32);
        ctx.restore();
      }

      /* forja: altar ritmico */
      if (cur.type === "FORGE") {
        const ax = W / 2;
        const ay = H / 2 - 20;
        ctx.save();
        ctx.shadowBlur = 22;
        ctx.shadowColor = "#ffe23d";
        ctx.strokeStyle = "#ffe23d";
        ctx.lineWidth = 3;
        ctx.strokeRect(ax - 22, ay - 18, 44, 36);
        ctx.globalAlpha = 0.5 + Math.sin(now / 200) * 0.3;
        ctx.fillStyle = "#ffe23d";
        ctx.fillRect(ax - 10, ay - 8, 20, 16);
        ctx.globalAlpha = 1;
        ctx.font = "8px 'Press Start 2P', monospace";
        ctx.textAlign = "center";
        ctx.fillText("FORJA", ax, ay - 28);
        ctx.restore();
      }

      /* sala de desafio: altar opcional de ondas elite */
      if (cur.type === "CHALLENGE" && (cur.challengeWave ?? 0) === 0) {
        const ax = W / 2;
        const ay = H / 2 - 20;
        ctx.save();
        ctx.shadowBlur = 24;
        ctx.shadowColor = "#ff2e5b";
        ctx.strokeStyle = "#ff2e5b";
        ctx.lineWidth = 3;
        drawShape(ctx, "diamond", ax, ay, 22, now / 900, "stroke");
        ctx.globalAlpha = 0.55 + Math.sin(now / 180) * 0.3;
        ctx.fillStyle = "#ffe23d";
        drawShape(ctx, "diamond", ax, ay, 11, -now / 900, "fill");
        ctx.globalAlpha = 1;
        ctx.font = "8px 'Press Start 2P', monospace";
        ctx.textAlign = "center";
        ctx.fillStyle = "#ff2e5b";
        ctx.fillText("⚔ DESAFIO ELITE", ax, ay - 32);
        ctx.fillStyle = "#ffe23d";
        ctx.font = "6px 'Press Start 2P', monospace";
        ctx.fillText("ENCOSTE P/ INICIAR (2 ONDAS)", ax, ay + 36);
        ctx.restore();
      }

      /* pickups */
      for (const p of pickups.current) {
        ctx.save();
        ctx.shadowBlur = 16;
        ctx.shadowColor = p.color;
        ctx.fillStyle = p.color;
        const bob = Math.sin(now / 220) * 3;
        if (p.kind === "coin") {
          ctx.beginPath();
          ctx.arc(p.x, p.y + bob, 5, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(p.x - 8, p.y - 8 + bob, 16, 16);
        }
        ctx.restore();
      }

      /* pocas de som */
      for (const pl of pools.current) {
        ctx.save();
        ctx.globalAlpha = 0.25 + Math.sin(now / 120) * 0.08;
        ctx.fillStyle = "#b14dff";
        ctx.shadowBlur = 24;
        ctx.shadowColor = "#b14dff";
        ctx.beginPath();
        ctx.arc(pl.x, pl.y, pl.r * (1 - pl.t / pl.life / 4), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      /* feixes laser (Beam Synth) */
      for (const bm of beams.current) {
        ctx.save();
        ctx.globalAlpha = 0.85;
        ctx.strokeStyle = "#3dff9e";
        ctx.shadowBlur = 20;
        ctx.shadowColor = "#3dff9e";
        ctx.lineWidth = 6 + Math.sin(now / 40) * 2;
        ctx.beginPath();
        ctx.moveTo(bm.x, bm.y);
        ctx.lineTo(bm.x + Math.cos(bm.a) * 1200, bm.y + Math.sin(bm.a) * 1200);
        ctx.stroke();
        ctx.restore();
      }

      /* telegraphs no chao e linhas de mira (Laser-Sniper, Glitch Teleporte, Perseguidor Distorcido) */
      for (const e of cur.enemies) {
        if (e.spawnT > 0 || e.hp <= 0) continue;
        if (e.lock) {
          ctx.save();
          const frozenLock = !!e.lockFrozen;
          ctx.globalAlpha = frozenLock ? 0.85 + Math.sin(now / 35) * 0.15 : 0.45 + Math.sin(now / 90) * 0.2;
          ctx.strokeStyle = frozenLock ? "#ffffff" : "#ff2e5b";
          ctx.shadowBlur = frozenLock ? 18 : 12;
          ctx.shadowColor = frozenLock ? "#ffffff" : "#ff2e5b";
          ctx.lineWidth = frozenLock ? 3 : 2;
          ctx.beginPath();
          ctx.moveTo(e.x, e.y);
          ctx.lineTo(e.lock.x, e.lock.y);
          ctx.stroke();
          ctx.restore();
        }
        if (e.dualLocks) {
          const frozenLock = !!e.lockFrozen;
          ctx.save();
          ctx.globalAlpha = frozenLock ? 0.85 + Math.sin(now / 35) * 0.15 : 0.45 + Math.sin(now / 80) * 0.2;
          ctx.strokeStyle = frozenLock ? "#ffffff" : "#ff2e5b";
          ctx.shadowBlur = frozenLock ? 18 : 12;
          ctx.shadowColor = frozenLock ? "#ffffff" : "#ff2e5b";
          ctx.lineWidth = frozenLock ? 2.8 : 1.8;
          for (const lk of e.dualLocks) {
            ctx.beginPath();
            ctx.moveTo(e.x, e.y);
            ctx.lineTo(lk.x, lk.y);
            ctx.stroke();
          }
          ctx.restore();
        }
        if (e.sonicBombs && e.sonicBombs.length > 0) {
          for (const sb of e.sonicBombs) {
            const frac = Math.max(0.15, sb.stepsLeft / 4);
            ctx.save();
            ctx.strokeStyle = "#c8ff3d";
            ctx.shadowBlur = 12;
            ctx.shadowColor = "#c8ff3d";
            ctx.lineWidth = 2;
            ctx.globalAlpha = 0.4 + (1 - frac) * 0.55;
            ctx.setLineDash([6, 4]);
            ctx.beginPath();
            ctx.arc(sb.x, sb.y, 64, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.fillStyle = sb.stepsLeft <= 1 ? "#ffffff" : "#c8ff3d";
            ctx.beginPath();
            ctx.arc(sb.x, sb.y, 7 + (1 - frac) * 5, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        }
        if ((e.prismChargeSteps ?? 0) > 0) {
          const frac = Math.max(0.15, (5 - (e.prismChargeSteps ?? 1)) / 4);
          ctx.save();
          ctx.strokeStyle = "#00e5ff";
          ctx.shadowBlur = 14;
          ctx.shadowColor = "#00e5ff";
          ctx.lineWidth = 2.4;
          ctx.globalAlpha = 0.45 + (1 - frac) * 0.5;
          ctx.beginPath();
          ctx.arc(e.x, e.y, e.size / 2 + 12 + frac * 44, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
        if (e.dashLock) {
          const isCore = e.behavior === "SEMI_BOSS_CORE";
          ctx.save();
          ctx.globalAlpha = 0.65 + Math.sin(now / 50) * 0.25;
          ctx.strokeStyle = isCore ? "#ffaa00" : "#ffe23d";
          ctx.shadowBlur = 12;
          ctx.shadowColor = isCore ? "#ffaa00" : "#ffe23d";
          ctx.lineWidth = isCore ? 4 : 2.2;
          ctx.setLineDash(isCore ? [10, 5] : [6, 4]);
          ctx.beginPath();
          ctx.moveTo(e.x, e.y);
          ctx.lineTo(e.x + e.dashLock.dx * 150, e.y + e.dashLock.dy * 150);
          ctx.stroke();
          ctx.restore();
        }
        if (e.blinkTarget) {
          const bt = e.blinkTarget;
          const frac = Math.max(0.15, bt.stepsLeft / 4);
          ctx.save();
          ctx.strokeStyle = "#66f0ff";
          ctx.shadowBlur = 14;
          ctx.shadowColor = "#66f0ff";
          ctx.lineWidth = 2;
          ctx.globalAlpha = 0.55 + (1 - frac) * 0.45;
          ctx.beginPath();
          ctx.arc(bt.x, bt.y, 12 + frac * 18, 0, Math.PI * 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(bt.x, bt.y, 6, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
        if ((e.bassChargeSteps ?? 0) > 0) {
          const frac = Math.max(0.15, (5 - (e.bassChargeSteps ?? 1)) / 4);
          ctx.save();
          ctx.strokeStyle = "#ff6a00";
          ctx.shadowBlur = 14;
          ctx.shadowColor = "#ff6a00";
          ctx.lineWidth = 2.4;
          ctx.globalAlpha = 0.45 + (1 - frac) * 0.5;
          ctx.beginPath();
          ctx.arc(e.x, e.y, e.size / 2 + 10 + frac * 42, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      }

      /* enemies (Codex Visual: forma externa + forma interna + rastro neon) */
      for (const e of cur.enemies) {
        const def = getDef(e.defId);
        const shape = def.shape ?? "square";
        const rot = e.ang ?? 0;
        ctx.save();
        if (e.spawnT > 0) {
          ctx.globalAlpha = 0.4;
          ctx.strokeStyle = e.color;
          ctx.shadowBlur = 16;
          ctx.shadowColor = e.color;
          ctx.lineWidth = 2;
          const s = (0.5 - e.spawnT) / 0.5;
          drawShape(ctx, shape, e.x, e.y, (e.size / 2) * s, rot, "stroke");
          ctx.restore();
          continue;
        }

        /* Rastro neon estilizado para inimigos rapidos / ricochete */
        if (def.trail && e.trailPts && e.trailPts.length > 0) {
          for (let i = 0; i < e.trailPts.length; i++) {
            const pt = e.trailPts[i]!;
            const frac = (i + 1) / (e.trailPts.length + 1);
            ctx.save();
            ctx.globalAlpha = frac * 0.28;
            ctx.strokeStyle = e.color;
            ctx.shadowBlur = 10;
            ctx.shadowColor = e.color;
            ctx.lineWidth = 1.5;
            drawShape(ctx, shape, pt.x, pt.y, (e.size / 2) * (0.65 + frac * 0.3), pt.rot, "stroke");
            ctx.restore();
          }
        }

        ctx.shadowBlur = 16;
        ctx.shadowColor = e.color;
        ctx.fillStyle = e.hitFlash > 0 ? "#ffffff" : e.color;
        ctx.globalAlpha = e.stun > 0 ? 0.55 : 1;
        drawShape(ctx, shape, e.x, e.y, e.size / 2, rot, "fill");

        /* Forma interna combinada do Codex Visual (ex: Sniper = Hexagono + Triangulo) */
        if (def.innerShape) {
          ctx.save();
          ctx.shadowBlur = 6;
          ctx.fillStyle = "#0d0f18";
          drawShape(ctx, def.innerShape, e.x, e.y, e.size * 0.27, -rot * 0.6, "fill");
          ctx.strokeStyle = e.hitFlash > 0 ? "#ffffff" : "#ffffffcc";
          ctx.lineWidth = 1.6;
          drawShape(ctx, def.innerShape, e.x, e.y, e.size * 0.27, -rot * 0.6, "stroke");
          if (def.coreShape) {
            ctx.fillStyle = e.color;
            drawShape(ctx, def.coreShape, e.x, e.y, e.size * 0.13, rot * 1.2, "fill");
          }
          ctx.restore();
        }

        /* Regra Universal da Silhueta de Elite (double-stroke pulsando em neon no beat) */
        if (def.variant) {
          const eliteColor =
            ELITE_NEON_PALETTE[eliteBeatStep.current % ELITE_NEON_PALETTE.length]!;
          ctx.save();
          ctx.strokeStyle = eliteColor;
          ctx.shadowBlur = 12 + eliteBeatPulse.current * 8;
          ctx.shadowColor = eliteColor;
          ctx.lineWidth = 1.5 + eliteBeatPulse.current * 1.0;
          ctx.globalAlpha = 0.75 + eliteBeatPulse.current * 0.25;
          drawShape(ctx, shape, e.x, e.y, e.size / 2 + 3.5, rot, "stroke");
          ctx.restore();
        }

        /* Brilho de carga sincronizado ao beat (Torre Atiradora / Bass-Dropper / Siren) */
        if ((e.chargeGlow ?? 0) > 0 || (e.pulseFx ?? 0) > 0) {
          const g = Math.max(e.chargeGlow ?? 0, e.pulseFx ?? 0);
          ctx.save();
          ctx.strokeStyle = "#ffffff";
          ctx.shadowBlur = 14;
          ctx.shadowColor = e.color;
          ctx.lineWidth = 1.5 + g * 1.8;
          ctx.globalAlpha = g * 0.75;
          drawShape(ctx, shape, e.x, e.y, e.size / 2 + 4 + (1 - g) * 8, rot, "stroke");
          ctx.restore();
        }

        /* Indicador visual de Marca (Snare C / C+) */
        if ((e.markT ?? 0) > 0) {
          ctx.save();
          ctx.strokeStyle = "#8ad8ff";
          ctx.shadowBlur = 10;
          ctx.shadowColor = "#8ad8ff";
          ctx.lineWidth = 1.8;
          drawShape(ctx, "diamond", e.x, e.y, e.size / 2 + 5, now / 300, "stroke");
          ctx.restore();
        }
        if (e.behavior === "SIREN_SPEED_AURA") {
          ctx.globalAlpha = 0.3;
          ctx.strokeStyle = e.color;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(e.x, e.y, 34 + Math.sin(now / 200) * 6, 0, Math.PI * 2);
          ctx.stroke();
        }
        if (e.behavior === "INFECTED_SPEAKER_SPAWNER") {
          ctx.globalAlpha = 0.5 + Math.sin(now / 150) * 0.3;
          ctx.strokeStyle = "#3dff9e";
          ctx.lineWidth = 3;
          ctx.strokeRect(e.x - e.size / 2 - 5, e.y - e.size / 2 - 5, e.size + 10, e.size + 10);
          /* Sub-ruido visual em 2 tiles (80px) sinalizando zona de MUTE ao encostar */
          ctx.save();
          ctx.globalAlpha = 0.16 + Math.sin(now / 110) * 0.08;
          ctx.strokeStyle = "#ff4466";
          ctx.lineWidth = 1.5;
          ctx.setLineDash([5, 5]);
          ctx.beginPath();
          ctx.arc(e.x, e.y, TILE * 2, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
        if (e.behavior === "BOSS_BOUNCE_SPLIT" || e.behavior === "BOSS_TRI_SPIRAL") {
          ctx.globalAlpha = 0.35 + Math.sin(now / 130) * 0.15;
          ctx.strokeStyle = e.color;
          ctx.lineWidth = 3;
          drawShape(ctx, shape, e.x, e.y, e.size / 2 + 7, rot, "stroke");
        }
        if (e.behavior === "PENTAGON_AMBUSH") {
          const revActive = (e.reverseSteps ?? 0) > 0;
          ctx.globalAlpha = revActive || e.reverseWarn ? 0.75 + Math.sin(now / 60) * 0.25 : 0.4 + Math.sin(now / 110) * 0.2;
          ctx.strokeStyle = revActive ? "#b14dff" : e.reverseWarn ? "#ffffff" : "#c8ff3d";
          ctx.lineWidth = revActive ? 3 : 2;
          drawShape(ctx, "pentagon", e.x, e.y, e.size / 2 + 6, -rot, "stroke");
        }
        if (e.behavior === "SEMI_BOSS_CORE") {
          const exh = (e.exhaustSteps ?? 0) > 0;
          const oc = (e.overclockSteps ?? 0) > 0;
          const chg = (e.overclockCharge ?? 0) / 100;
          ctx.save();
          if (exh) {
            /* Janela de Exaustao: brilho branco-azulado (+35% dano recebido) */
            ctx.strokeStyle = "#a8f0ff";
            ctx.shadowBlur = 18;
            ctx.shadowColor = "#a8f0ff";
            ctx.lineWidth = 3;
            ctx.globalAlpha = 0.75 + Math.sin(now / 70) * 0.25;
            ctx.beginPath();
            ctx.arc(e.x, e.y, e.size / 2 + 6, 0, Math.PI * 2);
            ctx.stroke();
          } else if (oc) {
            ctx.strokeStyle = "#ffe23d";
            ctx.shadowBlur = 16;
            ctx.shadowColor = "#ffaa00";
            ctx.lineWidth = 3.2;
            ctx.beginPath();
            ctx.arc(e.x, e.y, e.size / 2 + 6, 0, Math.PI * 2);
            ctx.stroke();
          } else if (chg > 0) {
            /* Anel de carga progressivo 0..100% */
            ctx.strokeStyle = "#ffaa00";
            ctx.shadowBlur = 10;
            ctx.shadowColor = "#ffaa00";
            ctx.lineWidth = 2.6;
            ctx.beginPath();
            ctx.arc(e.x, e.y, e.size / 2 + 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * chg);
            ctx.stroke();
          }
          ctx.restore();
        }
        ctx.restore();
        ctx.fillStyle = "#00000088";
        ctx.fillRect(e.x - e.size / 2, e.y - e.size / 2 - 7, e.size, 3);
        ctx.fillStyle = e.color;
        ctx.fillRect(e.x - e.size / 2, e.y - e.size / 2 - 7, (e.size * e.hp) / e.maxHp, 3);
      }

      /* shots */
      for (const s of shots.current) {
        ctx.save();
        ctx.shadowBlur = 14;
        ctx.shadowColor = s.color;
        ctx.fillStyle = s.color;
        const rot = Math.atan2(s.vy, s.vx) + Math.PI / 2 + now / 240;
        /* rastro curto na direcao do movimento */
        const sp = Math.hypot(s.vx, s.vy) || 1;
        ctx.globalAlpha = 0.3;
        ctx.beginPath();
        ctx.lineWidth = s.r;
        ctx.strokeStyle = s.color;
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(s.x - (s.vx / sp) * s.r * 2.4, s.y - (s.vy / sp) * s.r * 2.4);
        ctx.stroke();
        ctx.globalAlpha = 1;
        drawShape(ctx, s.shape, s.x, s.y, s.r, rot, "fill");
        if (s.explode || s.fuse) {
          ctx.globalAlpha = 0.5 + Math.sin(now / 70) * 0.3;
          ctx.lineWidth = 2;
          ctx.strokeStyle = s.color;
          drawShape(ctx, s.shape, s.x, s.y, s.r + 4, -rot, "stroke");
        }
        ctx.restore();
      }


      /* blasts */
      for (const b of blasts.current) {
        ctx.save();
        const bc = b.color ?? "#b14dff";
        ctx.globalAlpha = Math.max(0, 1 - b.t / (b.maxT ?? 0.45));
        ctx.shadowBlur = 20;
        ctx.shadowColor = bc;
        ctx.strokeStyle = bc;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.t * (b.speed ?? 260), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      /* player */
      const px = Math.round(player.current.x - SIZE / 2);
      const py = Math.round(player.current.y - SIZE / 2);
      const parts = ["#2ec8ff", "#b14dff", "#ffe23d"];
      ctx.save();
      ctx.globalAlpha = invuln.current > 0 ? 0.55 : 1;
      parts.forEach((c, i) => {
        ctx.shadowBlur = 14 + pulse.current * 14;
        ctx.shadowColor = c;
        ctx.fillStyle = c;
        ctx.fillRect(px + 2, py + i * (SIZE / 3) + 1, SIZE - 4, SIZE / 3 - 2);
      });
      ctx.restore();

      /* aim reticle */
      ctx.save();
      ctx.shadowBlur = 10;
      ctx.shadowColor = "#ffffff";
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(
        player.current.x - 3 + Math.cos(aimAngle.current) * 24,
        player.current.y - 3 + Math.sin(aimAngle.current) * 24,
        6,
        6,
      );
      ctx.restore();

      if (chillT.current > 0 || boostT.current > 0 || acidT.current > 0) {
        const ringColor =
          acidT.current > 0 ? "#3dff9e" : chillT.current > 0 ? "#66e0ff" : "#ffe23d";
        ctx.save();
        ctx.globalAlpha = 0.7;
        ctx.shadowBlur = 12;
        ctx.shadowColor = ringColor;
        ctx.strokeStyle = ringColor;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(player.current.x, player.current.y, 22, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      if (dash.current.t > 0) {
        ctx.save();
        ctx.globalAlpha = 0.65;
        ctx.strokeStyle = "#2ec8ff";
        ctx.shadowBlur = 18;
        ctx.shadowColor = "#2ec8ff";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(player.current.x, player.current.y);
        ctx.lineTo(
          player.current.x - dash.current.x * 36,
          player.current.y - dash.current.y * 36,
        );
        ctx.stroke();
        ctx.restore();
      }

      if (shield.current > 0 || ghostHpRef.current > 0) {
        ctx.save();
        ctx.globalAlpha = ghostHpRef.current > 0 ? 0.85 : Math.min(1, shield.current * 2);
        ctx.shadowBlur = 18;
        ctx.shadowColor = "#2ec8ff";
        ctx.strokeStyle = "#2ec8ff";
        ctx.lineWidth = ghostHpRef.current > 0 ? 3 : 2;
        ctx.beginPath();
        ctx.arc(player.current.x, player.current.y, 28, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      /* death glitch */
      if (deadRef.current) {
        for (let i = 0; i < 14; i++) {
          const gy = Math.random() * H;
          const gh = 4 + Math.random() * 14;
          ctx.globalAlpha = 0.25 + Math.random() * 0.4;
          ctx.fillStyle = Math.random() > 0.5 ? "#ff2e5b" : "#2ec8ff";
          ctx.fillRect((Math.random() - 0.5) * 40, gy, W, gh);
        }
        ctx.globalAlpha = 1;
      }
      ctx.restore();
      } catch (err) {
        console.error("[NeonDungeon loop]", err);
      } finally {
        raf = requestAnimationFrame(loop);
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [addCoins, clearRoom, damagePlayer, ensureShopStock, enterRoom, fire, giveBlock, goToFloor, mounted]);

  const onMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    mouse.current = {
      x: ((e.clientX - rect.left) / rect.width) * W,
      y: ((e.clientY - rect.top) / rect.height) * H,
    };
  };

  const cur = floor.rooms[roomId];
  const inCombat = roomState === "COMBAT";

  if (!mounted) {
    return (
      <div className="h-[520px] w-full max-w-5xl rounded-lg border border-neon-magenta/30 bg-panel" />
    );
  }

  const touch = touchMode === true;
  const portraitTouch = touch && orientation === "PORTRAIT";
  const landscapeTouch = touch && orientation === "LANDSCAPE";

  return (
    <div
      className={
        touch
          ? "safe-mobile-shell fixed inset-0 z-10 flex h-[100dvh] w-[100dvw] touch-none select-none flex-col overflow-hidden bg-background"
          : "flex w-full max-w-5xl flex-col gap-3"
      }
    >
      {!touch && (
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-pixel text-lg text-neon-magenta drop-shadow-[0_0_12px_rgba(255,61,240,0.6)]">
              NEON DUNGEON
            </h1>
            <p className="mt-2 font-pixel text-[7px] leading-relaxed text-muted-foreground">
              WASD move · SHIFT dash · Mouse mira · TAB editor · I inv · P pausa · Sala{" "}
              {cur?.type ?? "?"} · {roomState}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={triggerDash}
              disabled={!dashReady}
              className="rounded-sm border border-neon-cyan bg-neon-cyan/10 px-3 py-2 font-pixel text-[9px] uppercase text-neon-cyan disabled:opacity-40"
            >
              {dashReady ? "» DASH" : `» ${Math.round(dashProgress * 100)}%`}
            </button>
            <button
              type="button"
              onClick={() => setInvOpen(true)}
              className="rounded-sm border border-neon-yellow bg-neon-yellow/10 px-3 py-2 font-pixel text-[9px] uppercase text-neon-yellow"
            >
              INV ({totalConsumables(consumables)})
            </button>
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              className="rounded-sm border border-neon-purple bg-neon-purple/10 px-3 py-2 font-pixel text-[9px] uppercase text-neon-purple"
            >
              {paused ? "Retomar" : "Pausar"}
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="rounded-sm border border-neon-purple bg-neon-purple/10 px-3 py-2 font-pixel text-[9px] uppercase text-neon-purple"
            >
              ⚙
            </button>
            <button
              type="button"
              onClick={() => setRunning((x) => !x)}
              className="rounded-sm border border-neon-cyan bg-neon-cyan/10 px-4 py-2 font-pixel text-[9px] uppercase text-neon-cyan shadow-neon-cyan hover:bg-neon-cyan/20"
            >
              {running ? "Parar" : "Tocar"}
            </button>
            {onExitToHub && (
              <button
                type="button"
                onClick={() => {
                  if (runKillsRef.current > 0 || runCoinsRef.current > 0 || floorRef.current.level > 1) {
                    flushRunStats();
                  }
                  onExitToHub();
                }}
                className="rounded-sm border border-neon-yellow/60 bg-neon-yellow/10 px-3 py-2 font-pixel text-[9px] uppercase text-neon-yellow"
              >
                Hub
              </button>
            )}
          </div>
        </div>
      )}

      <div
        className={`relative overflow-hidden ${
          touch
            ? portraitTouch
              ? "flex flex-1 flex-col items-center justify-start pt-[16dvh]"
              : "flex flex-1 items-center justify-center"
            : "rounded-lg border border-neon-magenta/40 shadow-neon-magenta"
        }`}
        style={{ filter: `brightness(${settings.brightness})` }}
      >
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          onMouseMove={onMouseMove}
          className={
            touch
              ? portraitTouch
                ? "block aspect-video w-full max-h-[52dvh] object-contain [image-rendering:pixelated]"
                : "block h-full w-full object-contain [image-rendering:pixelated]"
              : "block w-full [image-rendering:pixelated]"
          }
        />

        {touch ? (
          <>
            <TouchControls
              orientation={orientation}
              input={touchInput}
              enabled={!frozenRef.current}
              dashReady={dashReady}
              dashProgress={dashProgress}
              onDash={triggerDash}
              slot1={
                quickSlots[0]
                  ? {
                      icon: getConsumable(quickSlots[0]).icon,
                      color: getConsumable(quickSlots[0]).color,
                      count: consumables[quickSlots[0]] ?? 0,
                    }
                  : null
              }
              slot2={
                quickSlots[1]
                  ? {
                      icon: getConsumable(quickSlots[1]).icon,
                      color: getConsumable(quickSlots[1]).color,
                      count: consumables[quickSlots[1]] ?? 0,
                    }
                  : null
              }
              onTriggerSlot={(idx) => {
                const id = quickSlots[idx];
                if (id) useConsumable(id);
              }}
            />
            <MobileHUD
              hp={hp}
              maxHp={maxHp}
              ghostHp={ghostHp}
              coins={coins}
              floor={floor}
              roomId={roomId}
              orientation={orientation}
              editing={hudEditing}
              paused={paused}
              isFullscreen={isFullscreen}
              layout={hudLayout}
              revealMap={!!cheats.CM2}
              infiniteCoins={!!cheats.CM7}
              onMix={() => setEditorOpen(true)}
              onInventory={() => setInvOpen(true)}
              onPause={() => setPaused((p) => !p)}
              onConfig={() => setSettingsOpen(true)}
              onOpenMap={() => setMapOpen(true)}
              onToggleFullscreen={toggleFullscreen}
            />
            {hudEditing && (
              <div className="absolute inset-x-0 bottom-3 z-40 flex justify-center">
                <button
                  type="button"
                  onClick={() => setHudEditing(false)}
                  className="rounded-sm border border-neon-magenta bg-background/80 px-4 py-2 font-pixel text-[9px] uppercase text-neon-magenta"
                >
                  Salvar layout
                </button>
              </div>
            )}
          </>
        ) : (
          <HUD
            hp={hp}
            maxHp={maxHp}
            ghostHp={ghostHp}
            coins={coins}
            floor={floor}
            roomId={roomId}
            revealMap={!!cheats.CM2}
            infiniteCoins={!!cheats.CM7}
            onOpenMap={() => setMapOpen(true)}
          />
        )}
        <Sequencer
          pattern={pattern}
          currentStep={currentStep}
          bpm={clampEffectiveBpm(bpm, bpmMod, overdriveActive)}
          compact={landscapeTouch}
          reversed={reverseBeat}
          muted={mutedBeat}
        />

        {askDevice && touchMode === null && (
          <DeviceModal
            onPick={(t) => {
              setTouchMode(t);
              setAskDevice(false);
            }}
          />
        )}

        {settingsOpen && (
          <SettingsModal
            settings={settings}
            onChange={updateSettings}
            editing={hudEditing}
            onToggleEditing={(v) => {
              setHudEditing(v);
              if (v) setSettingsOpen(false);
            }}
            onResetLayout={hudLayout.reset}
            onClose={() => setSettingsOpen(false)}
            cheats={cheats}
            onCheat={applyCheat}

          />
        )}

        {transition && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-background/90 px-4 text-center font-pixel text-[10px] uppercase text-neon-cyan">
            {transition}
          </div>
        )}

        {bossIntro && !dead && (
          <BossIntroBanner tier={bossIntro.tier} name={bossIntro.name} color={bossIntro.color} />
        )}

        {rewardBanner && !transition && !dead && (
          <div className="pointer-events-none absolute inset-x-4 top-20 z-30 flex justify-center">
            <div className="rounded-md border border-neon-yellow bg-background/90 px-3 py-2 text-center font-pixel text-[8px] uppercase text-neon-yellow shadow-[0_0_16px_rgba(255,226,61,0.5)]">
              {rewardBanner}
            </div>
          </div>
        )}

        {mapOpen && !dead && (
          <MapModal
            floor={floor}
            currentId={roomId}
            hp={hp}
            maxHp={maxHp}
            coins={coins}
            kills={kills}
            bpm={clampEffectiveBpm(bpm, bpmMod, overdriveActive)}
            notesCount={countNotes(pattern)}
            revealMap={!!cheats.CM2}
            infiniteCoins={!!cheats.CM7}
            cheats={cheats}
            onClose={() => setMapOpen(false)}
          />
        )}

        {paused && !dead && !editorOpen && !mapOpen && !invOpen && !shopOpen && (
          <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 bg-background/85">
            <p className="font-pixel text-sm uppercase text-neon-purple">Pausado</p>
            <button
              type="button"
              onClick={() => setPaused(false)}
              className="rounded-sm border border-neon-cyan px-4 py-2 font-pixel text-[9px] uppercase text-neon-cyan"
            >
              Retomar
            </button>
            {onExitToHub && (
              <button
                type="button"
                onClick={() => {
                  if (runKillsRef.current > 0 || runCoinsRef.current > 0 || floorRef.current.level > 1) {
                    flushRunStats();
                  }
                  onExitToHub();
                }}
                className="rounded-sm border border-neon-yellow px-4 py-2 font-pixel text-[8px] uppercase text-neon-yellow"
              >
                Voltar ao Hub / Rankings
              </button>
            )}
          </div>
        )}

        {editorOpen && !dead && (
          <SequencerEditor
            pattern={pattern}
            inventory={blockInv}
            bpm={clampEffectiveBpm(bpm, bpmMod, overdriveActive)}
            currentStep={currentStep}
            infiniteBlocks={!!cheats.CM1}
            onPlace={placeBlock}
            onRemove={removeBlock}
            onClose={() => setEditorOpen(false)}
          />
        )}

        {invOpen && !dead && (
          <InventoryModal
            consumables={consumables}
            relics={relics}
            blocks={blockInv}
            quickSlots={quickSlots}
            coins={coins}
            infiniteCoins={!!cheats.CM7}
            infiniteBlocks={!!cheats.CM1}
            onUseConsumable={useConsumable}
            onAssignQuickSlot={assignQuickSlot}
            onRecycleBlock={recycleBlock}
            onOpenMix={() => {
              setInvOpen(false);
              setEditorOpen(true);
            }}
            onClose={() => setInvOpen(false)}
          />
        )}

        {shopOpen && !dead && shopStocks.current[roomId] && (
          <ShopModal
            level={floor.level}
            coins={coins}
            consumables={consumables}
            blocks={blockInv}
            offers={shopStocks.current[roomId]!.offers}
            rerolls={shopStocks.current[roomId]!.rerolls}
            message={shopMsg}
            infiniteCoins={!!cheats.CM7}
            infiniteBlocks={!!cheats.CM1}
            onBuy={buyShopOffer}
            onReroll={rerollShop}
            onSellConsumable={sellShopConsumable}
            onSellBlock={sellShopBlock}
            onClose={() => setShopOpen(false)}
          />
        )}

        {forgeOpen && !dead && (
          <ForgeModal
            level={floor.level}
            coins={coins}
            inventory={blockInv}
            message={forgeMsg}
            infiniteCoins={!!cheats.CM7}
            infiniteBlocks={!!cheats.CM1}
            onForge={forge}
            onClose={() => setForgeOpen(false)}
          />
        )}

        {dead && (
          <div className="absolute inset-0 z-40 flex flex-col items-center justify-center gap-4 bg-background/90">
            <h2 className="font-pixel text-xl text-neon-red drop-shadow-[0_0_16px_rgba(255,46,91,0.8)]">
              GAME OVER
            </h2>
            <div className="flex flex-col items-center gap-1 font-pixel text-[9px] leading-relaxed text-muted-foreground">
              <span>Andar alcançado: B{floor.level}</span>
              <span>Inimigos derrotados: {kills}</span>
              <span>Notas de ouro: {cheats.CM7 ? "∞" : coins}</span>
              <span>
                Música criada: {bpm} BPM · {countNotes(pattern)} notas
              </span>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={restart}
                className="rounded-sm border border-neon-red bg-neon-red/10 px-5 py-2.5 font-pixel text-[10px] uppercase text-neon-red"
              >
                Reiniciar Run
              </button>
              {onExitToHub && (
                <button
                  type="button"
                  onClick={onExitToHub}
                  className="rounded-sm border border-neon-cyan bg-neon-cyan/10 px-4 py-2.5 font-pixel text-[9px] uppercase text-neon-cyan"
                >
                  Hub / Rankings
                </button>
              )}
            </div>
          </div>
        )}

        {inCombat && (
          <div className="pointer-events-none absolute left-1/2 top-14 z-20 -translate-x-1/2 font-pixel text-[8px] uppercase text-neon-red">
            Combate — portas trancadas
          </div>
        )}
      </div>
    </div>
  );
}
