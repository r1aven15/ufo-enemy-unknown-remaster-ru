/** Изометрическая проекция (2:1) и обратное преобразование. */
export const TILE_W = 64;
export const TILE_H = 32;

export function isoToScreen(x: number, y: number): { sx: number; sy: number } {
  return { sx: (x - y) * (TILE_W / 2), sy: (x + y) * (TILE_H / 2) };
}

export function screenToIso(sx: number, sy: number): { x: number; y: number } {
  const x = (sx / (TILE_W / 2) + sy / (TILE_H / 2)) / 2;
  const y = (sy / (TILE_H / 2) - sx / (TILE_W / 2)) / 2;
  return { x, y };
}

export function isoDistance(ax: number, ay: number, bx: number, by: number): number {
  return Math.max(Math.abs(ax - bx), Math.abs(ay - by)) * 0.5 +
    Math.min(Math.abs(ax - bx), Math.abs(ay - by)) * 0.35;
}
