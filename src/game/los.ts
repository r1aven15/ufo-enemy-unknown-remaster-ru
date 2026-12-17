import type { BattleState, BattleUnit, Tile } from './types';

/** Супер-линия Брезенхэма: клетки, которые пересекает луч. */
export function linePoints(x0: number, y0: number, x1: number, y1: number): Array<{ x: number; y: number }> {
  const points: Array<{ x: number; y: number }> = [];
  let dx = Math.abs(x1 - x0);
  let dy = Math.abs(y1 - y0);
  let x = x0;
  let y = y0;
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;
  while (true) {
    points.push({ x, y });
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      x += sx;
    }
    if (e2 < dx) {
      err += dx;
      y += sy;
    }
  }
  return points;
}

function blocksSight(tile: Tile): boolean {
  return tile.opaque || tile.object === 'tree' || tile.object === 'wall' || tile.object === 'ufo_hull' || tile.object === 'rock';
}

/** Проверка прямой видимости между двумя клетками. */
export function hasLineOfSight(state: BattleState, ax: number, ay: number, bx: number, by: number): boolean {
  if (ax === bx && ay === by) return true;
  const pts = linePoints(ax, ay, bx, by);
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i];
    if (p.x < 0 || p.y < 0 || p.x >= state.width || p.y >= state.height) return false;
    if (blocksSight(state.tiles[p.y][p.x])) return false;
  }
  return true;
}

/** Бонус укрытия цели (0..40): стены/деревья рядом с целью мешают выстрелу. */
export function coverBonus(state: BattleState, shooter: BattleUnit, target: BattleUnit): number {
  let cover = 0;
  const pts = linePoints(shooter.x, shooter.y, target.x, target.y);
  // Клетка, предшествующая цели, — «укрытие перед целью».
  const before = pts.length > 1 ? pts[pts.length - 2] : null;
  if (before && state.tiles[before.y]?.[before.x]) {
    const t = state.tiles[before.y][before.x];
    if (t.object === 'crate') cover += 15;
    if (t.object === 'wall' || t.object === 'ufo_hull') cover += 25;
    if (t.object === 'rock') cover += 20;
    if (t.object === 'tree' || t.object === 'bush') cover += 10;
  }
  if (target.stance === 'crouch') cover += 15;
  return Math.min(cover, 45);
}

/** Собирает карту видимости для всех живых бойцов X-COM. */
export function computeSquadVision(state: BattleState): { visible: boolean[][]; explored: boolean[][] } {
  const visible: boolean[][] = Array.from({ length: state.height }, () => Array(state.width).fill(false));
  const explored: boolean[][] = state.explored.map((row) => [...row]);
  for (const unit of state.units) {
    if (!unit.alive || unit.faction !== 'xcom') continue;
    const range = unit.stance === 'crouch' ? 12 : 14;
    for (let y = 0; y < state.height; y++) {
      for (let x = 0; x < state.width; x++) {
        if (Math.abs(x - unit.x) > range || Math.abs(y - unit.y) > range) continue;
        if (!hasLineOfSight(state, unit.x, unit.y, x, y)) continue;
        visible[y][x] = true;
        explored[y][x] = true;
      }
    }
    // Позиция самого бойца всегда видна.
    visible[unit.y][unit.x] = true;
  }
  return { visible, explored };
}

export function distance(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(ax - bx, ay - by);
}

export function chebyshev(ax: number, ay: number, bx: number, by: number): number {
  return Math.max(Math.abs(ax - bx), Math.abs(ay - by));
}
