export type Behavior =
  | "RUSH_PLAYER"
  | "SHOOT_AT_PLAYER_PERIODIC"
  | "FLY_IGNORES_CHASMS"
  | "BOSS_PATTERN_WAVES_AND_PROJECTILES"
  | "SIREN_SPEED_AURA"
  | "BASS_DROP_SHOCKWAVE"
  | "LASER_SNIPER_LOCK"
  | "INFECTED_SPEAKER_SPAWNER"
  /* variantes */
  | "DASH_CHARGE"
  | "SHOOT_SPREAD_BURST"
  | "FLY_TELEPORT_BLINK"
  | "SIREN_HEALER"
  | "BASS_QUAKE_DOUBLE"
  /* bosses alternativos */
  | "BOSS_BOUNCE_SPLIT"
  | "BOSS_TRI_SPIRAL"
  /* big boss (a cada 15 andares) */
  | "BIG_BOSS_OMEGA"
  /* semi-bosses (sala do portal nos andares comuns) */
  | "PENTAGON_AMBUSH"
  | "SEMI_BOSS_PRISM"
  | "SEMI_BOSS_CORE";

/**
 * Forma desenhada do inimigo (Codex Visual — 5 formas oficiais):
 * - triangle: Rapido / Perseguidor / Investida
 * - square: Estatico / Tanque / Estrutura Pesada
 * - hexagon: Atirador / Artilharia / Laser
 * - circle: Multiplos Padroes / Ricochete / Suporte
 * - pentagon: Anomalia / Emboscador (fora do padrao normal da sala)
 */
export type EnemyShape = "square" | "circle" | "triangle" | "hexagon" | "pentagon";

export type EnemyTier = "common" | "elite" | "semiboss" | "boss" | "bigboss";

/** Paleta neon fixa que alterna no contorno externo de Elites a cada beat (handleStep). */
export const ELITE_NEON_PALETTE = ["#00ffcc", "#ffe23d", "#ff3df0", "#00e5ff"] as const;

export type EnemyDef = {
  id: string;
  name: string;
  hpBase: number;
  damageBase: number;
  speed: number;
  behavior: Behavior;
  fireRate?: number;
  color: string;
  /** inimigo variante (elite) */
  variant?: boolean;
  /** forma externa principal do Codex Visual */
  shape?: EnemyShape;
  /** forma interna combinada (ex: hexagono + triangulo no sniper) */
  innerShape?: EnemyShape;
  /** nucleo extra (usado no Big Boss) */
  coreShape?: EnemyShape;
  /** rastro neon estilizado para perseguidores rapidos / ricochete */
  trail?: boolean;
};

export const ENEMY_DEFS: EnemyDef[] = [
  {
    id: "chaser_neon",
    name: "Perseguidor Neon",
    hpBase: 15,
    damageBase: 1,
    speed: 2.0,
    behavior: "RUSH_PLAYER",
    color: "#00e5ff",
    shape: "triangle",
    trail: true,
  },
  {
    id: "turret_pixel",
    name: "Torre Atiradora",
    hpBase: 20,
    damageBase: 1,
    speed: 0,
    behavior: "SHOOT_AT_PLAYER_PERIODIC",
    fireRate: 2.0,
    color: "#00ffcc",
    shape: "hexagon",
  },
  {
    id: "floater_glitch",
    name: "Glitch Flutuante",
    hpBase: 12,
    damageBase: 1,
    speed: 1.7,
    behavior: "FLY_IGNORES_CHASMS",
    color: "#ffe23d",
    shape: "triangle",
    innerShape: "circle",
    trail: true,
  },
  {
    id: "boss_synth_lord",
    name: "O Maestro Subwoofer",
    hpBase: 420,
    damageBase: 2,
    speed: 1.25,
    behavior: "BOSS_PATTERN_WAVES_AND_PROJECTILES",
    color: "#b14dff",
    shape: "circle",
    innerShape: "hexagon",
  },
  {
    id: "boss_bouncer",
    name: "Sub-Esfera Ricochete",
    hpBase: 390,
    damageBase: 2,
    speed: 0,
    behavior: "BOSS_BOUNCE_SPLIT",
    color: "#00e5ff",
    shape: "circle",
    innerShape: "circle",
    trail: true,
  },
  {
    id: "boss_trigon",
    name: "Trigon Espiral",
    hpBase: 400,
    damageBase: 2,
    speed: 0.7,
    behavior: "BOSS_TRI_SPIRAL",
    fireRate: 0.14,
    color: "#ffe23d",
    shape: "hexagon",
    innerShape: "triangle",
  },
  {
    id: "big_boss_omega",
    name: "Ômega Sintetizador",
    hpBase: 860,
    damageBase: 2,
    speed: 1.0,
    behavior: "BIG_BOSS_OMEGA",
    fireRate: 0.9,
    color: "#ff3df0",
    shape: "circle",
    innerShape: "hexagon",
    coreShape: "triangle",
    trail: true,
  },
  {
    id: "pentagon_ambusher",
    name: "Pentágono Guardião",
    hpBase: 120,
    damageBase: 1,
    speed: 0.95,
    behavior: "PENTAGON_AMBUSH",
    fireRate: 1.35,
    color: "#c8ff3d",
    shape: "pentagon",
    innerShape: "hexagon",
    variant: true,
  },
  {
    id: "semi_boss_prism",
    name: "Prisma Ressonante",
    hpBase: 130,
    damageBase: 1,
    speed: 1.05,
    behavior: "SEMI_BOSS_PRISM",
    fireRate: 1.5,
    color: "#00e5ff",
    shape: "hexagon",
    innerShape: "circle",
    variant: true,
  },
  {
    id: "semi_boss_core",
    name: "Núcleo Overclock",
    hpBase: 140,
    damageBase: 2,
    speed: 1.1,
    behavior: "SEMI_BOSS_CORE",
    fireRate: 2.0,
    color: "#ffaa00",
    shape: "circle",
    innerShape: "triangle",
    trail: true,
    variant: true,
  },
  {
    id: "siren_support",
    name: "Siren",
    hpBase: 16,
    damageBase: 1,
    speed: 1.4,
    behavior: "SIREN_SPEED_AURA",
    color: "#ff8ad8",
    shape: "circle",
    innerShape: "triangle",
  },
  {
    id: "bass_dropper",
    name: "Bass-Dropper",
    hpBase: 36,
    damageBase: 2,
    speed: 0.8,
    behavior: "BASS_DROP_SHOCKWAVE",
    fireRate: 2.6,
    color: "#ff6a00",
    shape: "square",
    innerShape: "circle",
  },
  {
    id: "laser_sniper",
    name: "Laser-Sniper",
    hpBase: 16,
    damageBase: 2,
    speed: 0,
    behavior: "LASER_SNIPER_LOCK",
    color: "#ff2e5b",
    shape: "hexagon",
    innerShape: "triangle",
  },
  {
    id: "infected_speaker",
    name: "Caixa de Som Infectada",
    hpBase: 42,
    damageBase: 1,
    speed: 0,
    behavior: "INFECTED_SPEAKER_SPAWNER",
    color: "#3dff9e",
    shape: "square",
    innerShape: "circle",
  },
  /* ---------- variantes (elites) ---------- */
  {
    id: "chaser_neon_elite",
    name: "Perseguidor Distorcido",
    hpBase: 24,
    damageBase: 2,
    speed: 1.9,
    behavior: "DASH_CHARGE",
    fireRate: 2.2,
    color: "#ffe23d",
    shape: "triangle",
    innerShape: "triangle",
    trail: true,
    variant: true,
  },
  {
    id: "turret_pixel_burst",
    name: "Torre Tripla",
    hpBase: 28,
    damageBase: 1,
    speed: 0,
    behavior: "SHOOT_SPREAD_BURST",
    fireRate: 2.2,
    color: "#00c8ff",
    shape: "hexagon",
    innerShape: "hexagon",
    variant: true,
  },
  {
    id: "floater_glitch_blink",
    name: "Glitch Teleporte",
    hpBase: 16,
    damageBase: 1,
    speed: 1.5,
    behavior: "FLY_TELEPORT_BLINK",
    fireRate: 2.8,
    color: "#66f0ff",
    shape: "triangle",
    innerShape: "circle",
    trail: true,
    variant: true,
  },
  {
    id: "siren_healer",
    name: "Siren Curandeira",
    hpBase: 22,
    damageBase: 1,
    speed: 1.4,
    behavior: "SIREN_HEALER",
    fireRate: 3.2,
    color: "#ff5fa8",
    shape: "circle",
    innerShape: "square",
    variant: true,
  },
  {
    id: "bass_dropper_quake",
    name: "Bass-Quake",
    hpBase: 48,
    damageBase: 2,
    speed: 0.85,
    behavior: "BASS_QUAKE_DOUBLE",
    fireRate: 3.0,
    color: "#ff9500",
    shape: "square",
    innerShape: "circle",
    variant: true,
  },
];

/** Inimigos que aparecem no sorteio normal das salas. */
export const COMMON_ENEMY_IDS = [
  "chaser_neon",
  "turret_pixel",
  "floater_glitch",
  "siren_support",
  "bass_dropper",
  "laser_sniper",
];

/** Variantes elite: sorteadas com chance menor conforme o andar. */
/** Semi-bosses da sala do portal (andares comuns). */
export const SEMI_BOSS_IDS = ["pentagon_ambusher", "semi_boss_prism", "semi_boss_core"];

/** Bosses a cada 5 andares (B5, B10, B20...). */
export const BOSS_IDS = ["boss_synth_lord", "boss_bouncer", "boss_trigon"];

/** Big Boss a cada 15 andares (B15, B30, B45...). */
export const BIG_BOSS_ID = "big_boss_omega";

/** Chance de uma emboscada pentagonal apos limpar a sala. */
export const AMBUSH_CHANCE = 0.18;

export const VARIANT_ENEMY_IDS = [
  "chaser_neon_elite",
  "turret_pixel_burst",
  "floater_glitch_blink",
  "siren_healer",
  "bass_dropper_quake",
];

/** Chance de um slot de inimigo virar variante elite. */
export const variantChance = (floor: number) => Math.min(0.4, 0.08 + (floor - 1) * 0.05);

/** Sorteia um id de inimigo comum ou variante. */
export const rollEnemyId = (floor: number) =>
  Math.random() < variantChance(floor)
    ? VARIANT_ENEMY_IDS[Math.floor(Math.random() * VARIANT_ENEMY_IDS.length)]!
    : COMMON_ENEMY_IDS[Math.floor(Math.random() * COMMON_ENEMY_IDS.length)]!;

export const getDef = (id: string) => ENEMY_DEFS.find((e) => e.id === id) ?? ENEMY_DEFS[0]!;

/** Retorna o tier hierarquico do inimigo (usado para CC, Marca e Codex Visual). */
export function getEnemyTier(defId: string): EnemyTier {
  if (defId === BIG_BOSS_ID) return "bigboss";
  if (BOSS_IDS.includes(defId)) return "boss";
  if (SEMI_BOSS_IDS.includes(defId)) return "semiboss";
  if (getDef(defId).variant) return "elite";
  return "common";
}

/** Nova curva composta suave de HP por andar: round(base * 1.14^(andar - 1)). */
export const scaledHp = (base: number, floor: number) =>
  Math.round(base * Math.pow(1.14, Math.max(0, floor - 1)));

/** Escalamento de velocidade desacoplado do HP: min(1.45, 1 + (andar - 1) * 0.03). */
export const scaledSpeedMult = (floor: number) =>
  Math.min(1.45, 1 + Math.max(0, floor - 1) * 0.03);

/** Aplica Slow (Snare A/A+) respeitando a matriz de resistencia por tier. */
export function applyEnemySlow(e: Enemy, baseDuration: number) {
  const tier = getEnemyTier(e.defId);
  if (tier === "bigboss") return;
  if (tier === "boss") {
    e.slowT = Math.max(e.slowT ?? 0, baseDuration * 0.4); // 0.8s
    e.slowMul = Math.min(e.slowMul ?? 1, 0.9375); // 25% da forca (-6.25% vel)
    return;
  }
  if (tier === "semiboss") {
    e.slowT = Math.max(e.slowT ?? 0, baseDuration * 0.6); // 1.2s
    e.slowMul = Math.min(e.slowMul ?? 1, 0.875); // 50% da forca (-12.5% vel)
    return;
  }
  e.slowT = Math.max(e.slowT ?? 0, baseDuration); // 2.0s
  e.slowMul = Math.min(e.slowMul ?? 1, 0.75); // 100% da forca (-25% vel)
}

/** Aplica Freeze (Snare A+) respeitando a matriz de resistencia e cooldown interno anti-permastun. */
export function applyEnemyFreeze(e: Enemy, baseDuration: number) {
  if (baseDuration <= 0 || e.stun > 0) return;
  const tier = getEnemyTier(e.defId);
  if (tier === "bigboss") return;
  if ((e.ccImmuneT ?? 0) > 0) return;
  if (tier === "boss") {
    e.stun = 0.08; // micro-stutter
    e.ccImmuneT = 4.0; // 4.0s de imunidade apos descongelar
    return;
  }
  if (tier === "semiboss") {
    e.stun = 0.2;
    e.ccImmuneT = 2.5; // 2.5s de imunidade apos descongelar
    return;
  }
  e.stun = baseDuration; // 0.45s
}

/** Aplica Marca (Snare C / C+): +40%/+65% em Comuns/Elites/Semi-Boss; +25%/+40% em Boss/Big Boss. */
export function applyEnemyMark(
  e: Enemy,
  baseDuration: number,
  baseBonus: number,
  explode: boolean,
) {
  const tier = getEnemyTier(e.defId);
  const isMajorBoss = tier === "boss" || tier === "bigboss";
  const bonus = isMajorBoss ? (baseBonus >= 0.6 ? 0.4 : 0.25) : baseBonus;
  e.markT = Math.max(e.markT ?? 0, baseDuration);
  e.markBonus = Math.max(e.markBonus ?? 0, bonus);
  if (explode) e.markExplode = true;
}

/** Vida maxima garantida do jogador ao entrar no andar (3 inicial + 1 a cada 5 andares vencidos). */
export const guaranteedMaxHp = (floor: number) => 3 + Math.floor(Math.max(0, floor - 1) / 5);

/**
 * Escalamento de dano sincronizado com +1 HP Max garantido a cada 5 andares:
 * - B1–B5 (3 HP): comuns 1, elites/semi-boss/boss B5 max 2 (nunca hitkill)
 * - B6–B10 (4 HP): comuns 1, elites/semi-boss/boss B10 max 2
 * - B11–B15 (5 HP): comuns 2, elites/Big Boss B15 max 3
 * - B16+ (6+ HP): sobe +1 a cada 10 andares, sempre com teto (HP garantido - 2)
 */
export const scaledDamage = (base: number, floor: number) => {
  const gHp = guaranteedMaxHp(floor);
  const cap = gHp <= 3 ? 2 : gHp - 2;
  const bonus = Math.floor(Math.max(0, floor - 1) / 10);
  return Math.min(cap, Math.max(1, base + bonus));
};
/** Limite duro de inimigos vivos por sala. */
export const MAX_ENEMIES_PER_ROOM = 12;
/** Limite de inimigos simultaneos que um spawner mantem em campo. */
export const SPAWNER_ACTIVE_LIMIT = 6;
/** Total que cada Caixa de Som Infectada pode invocar. */
export const SPAWNER_BUDGET = 8;

export const enemyCount = (floor: number) => Math.min(3 + floor, 10);

export type Enemy = {
  uid: string;
  defId: string;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  damage: number;
  speed: number;
  behavior: Behavior;
  color: string;
  size: number;
  cooldown: number;
  spawnT: number;
  hitFlash: number;
  spikeT: number;
  /** paralisia restante em segundos (Stun Snare) */
  stun: number;
  /** passos do sequenciador acumulados (sniper / spawner) */
  steps: number;
  /** mira laser travada no jogador */
  lock: { x: number; y: number } | null;
  /** janela de efeito do Vamp Bass */
  vamp: number;
  /** quantos inimigos esta estrutura ja invocou (limite de spawner) */
  spawned?: number;
  /** investida ativa (DASH_CHARGE): tempo restante */
  dashT?: number;
  dvx?: number;
  dvy?: number;
  /** rotacao atual (boss triangular) */
  ang?: number;
  /** velocidade do ricochete (boss redondo) */
  bspeed?: number;
  /** quantas vezes este corpo ja se dividiu */
  splits?: number;
  /** tempo restante congelado (Chao Congelado: slow por 5s) */
  chillT?: number;
  /** desaceleracao leve por blocos do Mix */
  slowT?: number;
  /** multiplicador de velocidade do slow ativo (varia por tier) */
  slowMul?: number;
  /** cooldown interno de imunidade a novo freeze apos descongelar (anti-permastun) */
  ccImmuneT?: number;
  /** marca do Snare C / C+ (recebe +40% ou +65% de dano) */
  markT?: number;
  markBonus?: number;
  markExplode?: boolean;
  /** dano residual da Poca Expansiva (Synth A+) */
  burnT?: number;
  burnTick?: number;
  /** tempo restante sob acido (Chao Acido) */
  acidT?: number;
  acidTick?: number;
  /** tempo restante acelerado (Chao de Impulso) */
  boostT?: number;
  /** historico curto de posicoes para o rastro neon */
  trailPts?: { x: number; y: number; rot: number }[];
  /** micro-impulso ritmico do Perseguidor Neon (+35% vel por 0.15s) */
  rhythmBoostT?: number;
  /** brilho de carga sincronizado ao beat (Torre Atiradora / Bass-Dropper) */
  chargeGlow?: number;
  /** esquiva lateral curta do Glitch Flutuante ao disparar HAT */
  dodgeT?: number;
  dodgeVx?: number;
  dodgeVy?: number;
  /** buff de velocidade recebido do pulso da Siren (+25%/stack ate +50%) */
  sirenBuffT?: number;
  sirenStacks?: number;
  /** carga do Bass-Dropper nos passos 12-15 (progresso 1..4) */
  bassChargeSteps?: number;
  /** mira travada e congelada do Laser-Sniper nos 2 passos finais */
  lockFrozen?: boolean;
  /** telegraph direcional da investida do Perseguidor Distorcido (passos 6-7 / 14-15) */
  dashLock?: { dx: number; dy: number } | null;
  /** 4o tiro atrasado da Torre Tripla quando BPM >= 160 */
  delayedShotT?: number;
  delayedShotAng?: number;
  /** ponto holografico de teleporte do Glitch Teleporte (passo 12 -> passo 0) */
  blinkTarget?: { x: number; y: number; stepsLeft: number } | null;
  /** pulso visual sincronizado ao beat (Siren / Caixa Infectada) */
  pulseFx?: number;
  /** se e um Pentagono de emboscada em sala normal (85 HP, 44px, REVERSE 8 passos) */
  isAmbush?: boolean;
  /** contador de loops de 16 passos para ciclos de 2 loops (Pentagono / Prisma) */
  loopCount?: number;
  /** passos restantes de REVERSE imposto pelo Pentagono */
  reverseSteps?: number;
  /** aviso visual nos passos 14-15 antes de inverter o Mix */
  reverseWarn?: boolean;
  /** 2 miras laser convergentes do Pentagono Guardiao */
  dualLocks?: { x: number; y: number }[] | null;
  /** 2 bombas sonoras do Pentagono (passo 8 -> detonacao no passo 12, raio 64px) */
  sonicBombs?: { x: number; y: number; stepsLeft: number }[];
  /** rotacao de eixo (+45deg) do Prisma Ressonante ao receber explosao/Synth */
  prismRotOffset?: number;
  /** telegraph passos 12-15 do Pulso de Refracao do Prisma */
  prismChargeSteps?: number;
  /** carga 0..100 do Nucleo Overclock (enche com blocos disparados no Mix) */
  overclockCharge?: number;
  /** passos restantes no estado Overclock (16 passos) */
  overclockSteps?: number;
  /** passos restantes na Janela de Exaustao (12 passos: vel 0.4, +35% dano) */
  exhaustSteps?: number;
  /** telegraph de 0.55s da investida OFFBEAT do Nucleo Overclock */
  dashTeleT?: number;
};
