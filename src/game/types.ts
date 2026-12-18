/** Общие типы данных игры. */

export interface WeaponDef {
  id: string;
  name: string;
  class: string;
  damage: number;
  accuracy: number;
  tuSnap: number;
  tuAimed: number;
  tuAuto: number;
  range: number;
  ammoMax: number;
  reloadTu: number;
  weight: number;
  sprite: string;
  description: string;
  explosive?: boolean;
  blastRadius?: number;
  thrown?: boolean;
  heal?: number;
  psi?: boolean;
}

export interface AlienDef {
  id: string;
  name: string;
  hp: number;
  tu: number;
  reaction: number;
  accuracy: number;
  armor: number;
  psi: number;
  weapon: string;
  color: string;
  sprite: string;
  ufopedia: string;
  psiAttack: boolean;
  capture: boolean;
  flying?: boolean;
}

export interface CraftDef {
  id: string;
  name: string;
  latin?: string;
  role: 'fighter' | 'transport' | 'ultimate';
  maxSpeed: number;
  acceleration: number;
  fuel: number;
  weaponPods: number;
  damage: number;
  cargo: number;
  droneBay: number;
  hull: number;
  description: string;
  unlock?: string;
}

export interface ResearchDef {
  id: string;
  name: string;
  days: number;
  cost: number;
  requires: string[];
  unlocks: string[];
  description: string;
  category: 'Пришельцы' | 'Технологии' | 'Корабли' | 'Оружие';
}

export type TerrainKind = 'grass' | 'dirt' | 'road' | 'floor';
export type ObjectKind = 'none' | 'tree' | 'wall' | 'crate' | 'ufo_hull' | 'rock' | 'bush';

export interface Tile {
  terrain: TerrainKind;
  object: ObjectKind;
  /** Высота объекта в пикселях (для сортировки по глубине). */
  height: number;
  /** Проходимость клетки. */
  walkable: boolean;
  /** Блокирует ли обзор. */
  opaque: boolean;
  /** Прочность объекта (0 — неразрушимый). */
  hp: number;
  fire: number;
  smoke: number;
}

export type Faction = 'xcom' | 'alien';

export interface BattleUnit {
  id: string;
  name: string;
  faction: Faction;
  kind: string;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  tu: number;
  maxTu: number;
  energy: number;
  maxEnergy: number;
  morale: number;
  maxMorale: number;
  accuracy: number;
  reaction: number;
  strength: number;
  stance: 'stand' | 'crouch';
  weaponId: string;
  ammo: number;
  /** Сколько полных перезарядок осталось (запасные магазины из рюкзака). */
  ammoReserve?: number;
  inventory: { weaponId: string; ammo: number }[];
  armor: number;
  alive: boolean;
  kills: number;
  psi: number;
  hasMoved: boolean;
  hasFired: boolean;
  /** Позиция в начале хода (для отката). */
  turnStart: { x: number; y: number; tu: number };
}

export interface BattleLogEntry {
  id: number;
  text: string;
  type: 'info' | 'damage' | 'kill' | 'warn' | 'turn';
}

export interface ExplosionFx {
  id: number;
  x: number;
  y: number;
  radius: number;
  kind: 'explosion' | 'plasma' | 'smoke';
}

export interface MissionConfig {
  id: string;
  name: string;
  type: 'ufo_crash' | 'terror' | 'base_defense';
  aliens: { kind: string; count: number }[];
  seed: number;
  turnLimit: number;
}

export interface BattleState {
  mission: MissionConfig;
  width: number;
  height: number;
  tiles: Tile[][];
  units: BattleUnit[];
  selectedId: string | null;
  turn: number;
  phase: 'deploy' | 'player' | 'alien' | 'victory' | 'defeat';
  log: BattleLogEntry[];
  effects: ExplosionFx[];
  visible: boolean[][];
  explored: boolean[][];
  rngState: number;
  seq: number;
  stats: { shots: number; hits: number; kills: number; losses: number; turns: number };
  autoEndTurn: boolean;
}

export type ItemKind = 'armor' | 'utility' | 'ammo';

/** Предмет снаряжения: броня, граната, аптечка или запасной магазин. */
export interface ItemDef {
  id: string;
  name: string;
  kind: ItemKind;
  weight: number;
  cost: number;
  description: string;
  /** Класс защиты (только для брони). */
  armor?: number;
  /** Число зарядов (гранаты, аптечки). */
  charges?: number;
  /** Оружие, к которому подходят патроны. */
  ammoFor?: string;
  /** Сколько патронов в одном магазине. */
  ammoCount?: number;
  /** Технология, открывающая предмет. */
  requires?: string;
  sprite?: string;
}

/** Предмет в рюкзаке бойца. */
export interface SoldierItem {
  itemId: string;
  count: number;
}

export interface Soldier {
  id: string;
  name: string;
  rank: string;
  hp: number;
  maxHp: number;
  tu: number;
  accuracy: number;
  reaction: number;
  strength: number;
  armor: number;
  weaponId: string;
  /** Идентификатор надетой брони (см. items.json). */
  armorId?: string;
  /** Содержимое рюкзака. */
  items?: SoldierItem[];
  missions: number;
  kills: number;
  status: 'ok' | 'wounded' | 'dead';
}

export interface GeoBase {
  name: string;
  lat: number;
  lon: number;
  hangars: number;
  barracks: number;
  labs: number;
  workshops: number;
  radar: number;
  alienContainment: number;
}

export interface UfoContact {
  id: string;
  lat: number;
  lon: number;
  speed: number;
  size: 'small' | 'medium' | 'large';
  detected: boolean;
  hull: number;
  maxHull: number;
  mission: MissionConfig;
  shotDown: boolean;
  landed: boolean;
}

export interface Interception {
  id: string;
  craftId: string;
  ufoId: string;
  progress: number;
  log: string[];
  result: 'ongoing' | 'win' | 'lose';
}

export interface ResearchProject {
  id: string;
  daysLeft: number;
  scientists: number;
  active: boolean;
}

export interface GeoState {
  time: number;
  speed: number;
  funds: number;
  base: GeoBase;
  soldiers: Soldier[];
  contacts: UfoContact[];
  interceptions: Interception[];
  research: ResearchProject[];
  completedResearch: string[];
  unlockedWeapons: string[];
  availableCraft: string[];
  engineers: number;
  scientists: number;
  score: number;
  month: number;
  lastBattleResult: { missionName: string; victory: boolean; kills: number; losses: number } | null;
}
