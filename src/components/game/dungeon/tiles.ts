export const TILE = 40;
export const ROOM_W = 15;
export const ROOM_H = 11;

export const T = {
  FLOOR: 0,
  WALL: 1,
  CHASM: 2,
  ROCK: 3,
  SPIKE: 4,
  DOOR: 5,
  PORTAL: 6,
  PILLAR: 7,
  BPM_UP: 8,
  BPM_DOWN: 9,
  AMPLIFIER: 10,
  ICE: 11,
  ACID: 12,
  MUTE: 13,
  BOOST: 14,
  REVERSE: 15,
  SECRET_WALL: 16,
} as const;

export type TileId = (typeof T)[keyof typeof T];

export type TileProps = {
  id: TileId;
  name: string;
  /** blocks walking units (flyers ignore chasms) */
  solid: boolean;
  /** blocks projectiles */
  blocksShots: boolean;
  color: string;
};

export const TILE_PROPS: Record<number, TileProps> = {
  [T.FLOOR]: { id: T.FLOOR, name: "Chão", solid: false, blocksShots: false, color: "#12141f" },
  [T.WALL]: { id: T.WALL, name: "Parede", solid: true, blocksShots: true, color: "#1d2740" },
  [T.CHASM]: { id: T.CHASM, name: "Fosso", solid: true, blocksShots: false, color: "#05060b" },
  [T.ROCK]: { id: T.ROCK, name: "Obstáculo", solid: true, blocksShots: true, color: "#2a2140" },
  [T.SPIKE]: { id: T.SPIKE, name: "Espinho", solid: false, blocksShots: false, color: "#1a1420" },
  [T.DOOR]: { id: T.DOOR, name: "Porta", solid: false, blocksShots: false, color: "#101828" },
  [T.PORTAL]: { id: T.PORTAL, name: "Portal", solid: false, blocksShots: false, color: "#160b24" },
  [T.PILLAR]: { id: T.PILLAR, name: "Pilar", solid: true, blocksShots: true, color: "#2b2f4d" },
  [T.BPM_UP]: {
    id: T.BPM_UP,
    name: "Piso Acelerador",
    solid: false,
    blocksShots: false,
    color: "#2a1420",
  },
  [T.BPM_DOWN]: {
    id: T.BPM_DOWN,
    name: "Piso Desacelerador",
    solid: false,
    blocksShots: false,
    color: "#101c2a",
  },
  [T.AMPLIFIER]: {
    id: T.AMPLIFIER,
    name: "Piso Amplificador",
    solid: false,
    blocksShots: false,
    color: "#241a2e",
  },
  [T.ICE]: {
    id: T.ICE,
    name: "Chão Congelado",
    solid: false,
    blocksShots: false,
    color: "#0c2233",
  },
  [T.ACID]: {
    id: T.ACID,
    name: "Chão Ácido",
    solid: false,
    blocksShots: false,
    color: "#102616",
  },
  [T.MUTE]: {
    id: T.MUTE,
    name: "Chão de Estática",
    solid: false,
    blocksShots: false,
    color: "#1c1a26",
  },
  [T.BOOST]: {
    id: T.BOOST,
    name: "Chão de Impulso",
    solid: false,
    blocksShots: false,
    color: "#292310",
  },
  [T.REVERSE]: {
    id: T.REVERSE,
    name: "Chão Reverso",
    solid: false,
    blocksShots: false,
    color: "#26122c",
  },
  [T.SECRET_WALL]: {
    id: T.SECRET_WALL,
    name: "Parede Rachada",
    solid: true,
    blocksShots: true,
    color: "#212b48",
  },
};

/** Pilares destrutiveis comecam com esta vida. */
export const PILLAR_HP = 12;
/** Dano acumulado para quebrar uma parede rachada de sala secreta. */
export const SECRET_WALL_HP = 18;

export const DOOR_COLS = [6, 7];
export const DOOR_ROWS = [4, 5];
