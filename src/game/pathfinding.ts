import type { BattleState, BattleUnit, Tile } from './types';

export interface PathNode {
  x: number;
  y: number;
}

export interface PathResult {
  path: PathNode[];
  cost: number;
}

/** Стоимость шага в TU: 4 по прямой, 6 по диагонали (как в оригинале). */
export const TU_PER_TILE = 4;
export const TU_PER_DIAGONAL = 6;

export function tileMoveCost(tile: Tile, diagonal: boolean): number {
  const base = diagonal ? TU_PER_DIAGONAL : TU_PER_TILE;
  // Дороги и полы дешевле, кусты и грязь дороже.
  if (tile.terrain === 'road' || tile.terrain === 'floor') return base - 1;
  if (tile.object === 'bush') return base + 2;
  if (tile.terrain === 'dirt') return base + 1;
  return base;
}

export function unitAt(state: BattleState, x: number, y: number): BattleUnit | undefined {
  return state.units.find((u) => u.alive && u.x === x && u.y === y);
}

export function isPassable(state: BattleState, x: number, y: number, ignoreId?: string): boolean {
  if (x < 0 || y < 0 || x >= state.width || y >= state.height) return false;
  if (!state.tiles[y][x].walkable) return false;
  const occupant = state.units.find((u) => u.alive && u.x === x && u.y === y && u.id !== ignoreId);
  return !occupant;
}

const DIRS: Array<[number, number, boolean]> = [
  [1, 0, false],
  [-1, 0, false],
  [0, 1, false],
  [0, -1, false],
  [1, 1, true],
  [1, -1, true],
  [-1, 1, true],
  [-1, -1, true]
];

function heuristic(ax: number, ay: number, bx: number, by: number): number {
  const dx = Math.abs(ax - bx);
  const dy = Math.abs(ay - by);
  return Math.max(dx, dy) * TU_PER_TILE + Math.min(dx, dy) * (TU_PER_DIAGONAL - TU_PER_TILE);
}

/**
 * A* с ограничением по бюджету TU. Возвращает путь (без стартовой клетки) и его стоимость.
 * Диагональ запрещена, если обе смежные ортогональные клетки непроходимы (срез углов).
 */
export function findPath(
  state: BattleState,
  start: PathNode,
  goal: PathNode,
  maxCost = Infinity
): PathResult | null {
  if (start.x === goal.x && start.y === goal.y) return { path: [], cost: 0 };
  if (!isPassable(state, goal.x, goal.y)) return null;

  const key = (x: number, y: number) => y * state.width + x;
  const open: Array<{ x: number; y: number; g: number; f: number }> = [
    { x: start.x, y: start.y, g: 0, f: heuristic(start.x, start.y, goal.x, goal.y) }
  ];
  const gScore = new Map<number, number>([[key(start.x, start.y), 0]]);
  const cameFrom = new Map<number, number>();

  while (open.length) {
    open.sort((a, b) => a.f - b.f);
    const current = open.shift()!;
    if (current.x === goal.x && current.y === goal.y) {
      const path: PathNode[] = [];
      let cur = key(goal.x, goal.y);
      while (cameFrom.has(cur)) {
        const px = cur % state.width;
        const py = Math.floor(cur / state.width);
        path.unshift({ x: px, y: py });
        cur = cameFrom.get(cur)!;
      }
      return { path, cost: gScore.get(key(goal.x, goal.y)) ?? 0 };
    }
    for (const [dx, dy, diag] of DIRS) {
      const nx = current.x + dx;
      const ny = current.y + dy;
      if (!isPassable(state, nx, ny)) continue;
      if (diag) {
        if (!isPassable(state, current.x + dx, current.y) || !isPassable(state, current.x, current.y + dy)) {
          continue;
        }
      }
      const stepCost = tileMoveCost(state.tiles[ny][nx], diag);
      const tentative = current.g + stepCost;
      if (tentative > maxCost) continue;
      const k = key(nx, ny);
      if (tentative < (gScore.get(k) ?? Infinity)) {
        gScore.set(k, tentative);
        cameFrom.set(k, key(current.x, current.y));
        open.push({ x: nx, y: ny, g: tentative, f: tentative + heuristic(nx, ny, goal.x, goal.y) });
      }
    }
  }
  return null;
}

/** Карта достижимых клеток за бюджет TU: ключ = y * width + x, значение = стоимость. */
export function computeReachable(state: BattleState, unit: BattleUnit, budget = unit.tu): Map<number, number> {
  const result = new Map<number, number>();
  const key = (x: number, y: number) => y * state.width + x;
  const best = new Map<number, number>([[key(unit.x, unit.y), 0]]);
  const queue: Array<{ x: number; y: number; g: number }> = [{ x: unit.x, y: unit.y, g: 0 }];
  while (queue.length) {
    queue.sort((a, b) => a.g - b.g);
    const cur = queue.shift()!;
    if (cur.g > (best.get(key(cur.x, cur.y)) ?? Infinity)) continue;
    for (const [dx, dy, diag] of DIRS) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (!isPassable(state, nx, ny, unit.id)) continue;
      if (diag && (!isPassable(state, cur.x + dx, cur.y, unit.id) || !isPassable(state, cur.x, cur.y + dy, unit.id))) {
        continue;
      }
      const g = cur.g + tileMoveCost(state.tiles[ny][nx], diag);
      if (g > budget) continue;
      const k = key(nx, ny);
      if (g < (best.get(k) ?? Infinity)) {
        best.set(k, g);
        result.set(k, g);
        queue.push({ x: nx, y: ny, g });
      }
    }
  }
  return result;
}

export function stepToward(unit: BattleUnit, target: PathNode): { x: number; y: number } {
  return {
    x: unit.x + Math.sign(target.x - unit.x),
    y: unit.y + Math.sign(target.y - unit.y)
  };
}
