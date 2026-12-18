import { Rng } from './rng';
import type { BattleState, MissionConfig, Tile } from './types';

const W = 20;
const H = 20;

function emptyTile(terrain: Tile['terrain'] = 'grass'): Tile {
  return { terrain, object: 'none', height: 0, walkable: true, opaque: false, hp: 0, fire: 0, smoke: 0 };
}

function setObject(tiles: Tile[][], x: number, y: number, object: Tile['object'], hp = 0) {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const tile = tiles[y][x];
  tile.object = object;
  switch (object) {
    case 'tree':
      tile.walkable = false;
      tile.opaque = true;
      tile.hp = 40;
      tile.height = 76;
      break;
    case 'wall':
      tile.walkable = false;
      tile.opaque = true;
      tile.hp = 90;
      tile.height = 56;
      break;
    case 'ufo_hull':
      tile.walkable = false;
      tile.opaque = true;
      tile.hp = 120;
      tile.height = 60;
      break;
    case 'rock':
      tile.walkable = false;
      tile.opaque = true;
      tile.hp = 100;
      tile.height = 26;
      break;
    case 'crate':
      tile.walkable = false;
      tile.opaque = true;
      tile.hp = 30;
      tile.height = 30;
      break;
    case 'bush':
      tile.walkable = true;
      tile.opaque = false;
      tile.hp = 10;
      tile.height = 18;
      break;
    default:
      tile.walkable = true;
      tile.opaque = false;
      tile.hp = hp;
      tile.height = 0;
  }
}

/** Процедурная карта фермы с местом крушения НЛО. */
export function generateMap(mission: MissionConfig): { tiles: Tile[][]; xcomSpawn: { x: number; y: number }[]; alienSpawn: { x: number; y: number }[] } {
  const rng = new Rng(mission.seed);
  const tiles: Tile[][] = Array.from({ length: H }, () => Array.from({ length: W }, () => emptyTile()));

  // Грязевые пятна
  for (let i = 0; i < 7; i++) {
    const cx = rng.int(2, W - 3);
    const cy = rng.int(2, H - 3);
    const r = rng.int(1, 3);
    for (let y = cy - r; y <= cy + r; y++) {
      for (let x = cx - r; x <= cx + r; x++) {
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        if (Math.hypot(x - cx, y - cy) <= r && rng.chance(75)) tiles[y][x].terrain = 'dirt';
      }
    }
  }

  // Дорога через карту
  const roadY = 12;
  for (let x = 0; x < W; x++) {
    tiles[roadY][x].terrain = 'road';
    tiles[roadY][x].walkable = true;
    if (rng.chance(40)) tiles[roadY + 1][x].terrain = 'road';
  }

  // Фермерский дом (интерьер с проходами)
  const hx = 13;
  const hy = 4;
  for (let y = hy; y < hy + 5; y++) {
    for (let x = hx; x < hx + 6; x++) {
      tiles[y][x].terrain = 'floor';
      tiles[y][x].walkable = true;
      const edge = y === hy || y === hy + 4 || x === hx || x === hx + 5;
      if (edge) setObject(tiles, x, y, 'wall');
    }
  }
  // Дверные проёмы
  for (const [dx, dy] of [
    [hx + 2, hy],
    [hx + 5, hy + 2],
    [hx + 2, hy + 4],
    [hx, hy + 2]
  ]) {
    setObject(tiles, dx, dy, 'none');
  }
  // Внутренняя перегородка
  setObject(tiles, hx + 3, hy + 2, 'wall');
  setObject(tiles, hx + 3, hy + 3, 'crate');

  // Крушение НЛО: круглый корпус
  const ux = 5;
  const uy = 5;
  for (let y = uy - 4; y <= uy + 4; y++) {
    for (let x = ux - 4; x <= ux + 4; x++) {
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const d = Math.hypot(x - ux, y - uy);
      if (d > 4.4) continue;
      tiles[y][x].terrain = 'floor';
      tiles[y][x].walkable = true;
      if (d > 3.4) setObject(tiles, x, y, 'ufo_hull');
    }
  }
  // Пролом в корпусе НЛО
  setObject(tiles, ux + 3, uy + 3, 'none');
  setObject(tiles, ux - 4, uy, 'none');
  setObject(tiles, ux, uy - 4, 'none');
  // Обломки вокруг
  for (let i = 0; i < 14; i++) {
    const ang = rng.float() * Math.PI * 2;
    const rad = 4.6 + rng.float() * 3.2;
    const x = Math.round(ux + Math.cos(ang) * rad);
    const y = Math.round(uy + Math.sin(ang) * rad);
    if (x < 0 || y < 0 || x >= W || y >= H) continue;
    if (tiles[y][x].object !== 'none' || tiles[y][x].terrain === 'road') continue;
    if (rng.chance(50)) setObject(tiles, x, y, 'crate');
    else if (rng.chance(40)) setObject(tiles, x, y, 'rock');
    else setObject(tiles, x, y, 'bush');
  }

  // Лесополосы
  for (let i = 0; i < 26; i++) {
    const x = rng.int(1, W - 2);
    const y = rng.int(1, H - 2);
    if (tiles[y][x].object !== 'none' || tiles[y][x].terrain === 'floor' || tiles[y][x].terrain === 'road') continue;
    if (Math.hypot(x - ux, y - uy) < 6) continue;
    if (Math.hypot(x - (hx + 3), y - (hy + 2)) < 5) continue;
    setObject(tiles, x, y, rng.chance(70) ? 'tree' : 'bush');
  }

  // Зоны высадки: X-COM — юго-запад, пришельцы — в НЛО и вокруг
  const xcomSpawn: { x: number; y: number }[] = [];
  for (let y = 16; y <= 18; y++) {
    for (let x = 1; x <= 4; x++) {
      tiles[y][x].walkable = true;
      if (tiles[y][x].object === 'tree' || tiles[y][x].object === 'rock' || tiles[y][x].object === 'crate') {
        setObject(tiles, x, y, 'none');
      }
      xcomSpawn.push({ x, y });
    }
  }
  const alienSpawn: { x: number; y: number }[] = [];
  for (let y = uy - 2; y <= uy + 2; y++) {
    for (let x = ux - 2; x <= ux + 2; x++) {
      if (tiles[y][x].walkable && tiles[y][x].object === 'none') alienSpawn.push({ x, y });
    }
  }
  // Резервные точки для пришельцев
  for (let y = 2; y < 8; y++) {
    for (let x = 2; x < 9; x++) {
      if (tiles[y][x].walkable && tiles[y][x].object === 'none') alienSpawn.push({ x, y });
    }
  }

  // Отряд высаживается в шахматном порядке, чтобы бойцы не перекрывали друг друга.
  const spread = [...xcomSpawn.filter((p) => (p.x + p.y) % 2 === 0), ...xcomSpawn.filter((p) => (p.x + p.y) % 2 === 1)];
  return { tiles, xcomSpawn: spread, alienSpawn: shuffle(alienSpawn, rng) };
}

function shuffle<T>(arr: T[], rng: Rng): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export const MAP_SIZE = { width: W, height: H };
export type { BattleState };
