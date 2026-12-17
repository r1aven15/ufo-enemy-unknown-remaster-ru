import { describe, expect, it } from 'vitest';
import { createBattle, moveUnit } from '../../src/game/battle';
import { computeReachable, findPath, isPassable } from '../../src/game/pathfinding';
import { makeTrainingMission } from '../../src/game/geoscape';
import type { Soldier } from '../../src/game/types';

const roster = (): Soldier[] =>
  Array.from({ length: 4 }, (_, i) => ({
    id: `s${i}`,
    name: `Боец ${i}`,
    rank: 'Рядовой',
    hp: 35,
    maxHp: 35,
    tu: 60,
    accuracy: 60,
    reaction: 40,
    strength: 30,
    armor: 0,
    weaponId: 'rifle',
    missions: 0,
    kills: 0,
    status: 'ok' as const
  }));

describe('Поиск пути', () => {
  it('строит путь до свободной клетки и считает стоимость в TU', () => {
    const state = createBattle(makeTrainingMission(101), roster());
    const unit = state.units.find((u) => u.faction === 'xcom')!;
    const goal = { x: unit.x + 1, y: unit.y - 1 };
    const result = findPath(state, { x: unit.x, y: unit.y }, goal, 60);
    expect(result).not.toBeNull();
    expect(result!.cost).toBeGreaterThan(0);
    expect(result!.path[result!.path.length - 1]).toEqual(goal);
  });

  it('не прокладывает путь в непроходимую клетку', () => {
    const state = createBattle(makeTrainingMission(202), roster());
    const unit = state.units.find((u) => u.faction === 'xcom')!;
    let wall: { x: number; y: number } | null = null;
    for (let y = 0; y < state.height && !wall; y++) {
      for (let x = 0; x < state.width && !wall; x++) {
        if (!state.tiles[y][x].walkable) wall = { x, y };
      }
    }
    expect(wall).not.toBeNull();
    expect(findPath(state, { x: unit.x, y: unit.y }, wall!, 999)).toBeNull();
    expect(isPassable(state, wall!.x, wall!.y)).toBe(false);
  });

  it('карта достижимости не выходит за бюджет TU', () => {
    const state = createBattle(makeTrainingMission(303), roster());
    const unit = state.units.find((u) => u.faction === 'xcom')!;
    const reachable = computeReachable(state, unit, 20);
    expect(reachable.size).toBeGreaterThan(0);
    for (const cost of reachable.values()) expect(cost).toBeLessThanOrEqual(20);
  });

  it('перемещение списывает TU и меняет координаты', () => {
    const state = createBattle(makeTrainingMission(404), roster());
    const unit = state.units.find((u) => u.faction === 'xcom')!;
    const startTu = unit.tu;
    const neighbours = [
      { x: unit.x, y: unit.y - 1 },
      { x: unit.x + 1, y: unit.y },
      { x: unit.x - 1, y: unit.y },
      { x: unit.x, y: unit.y + 1 }
    ];
    const goal = neighbours.find((n) => isPassable(state, n.x, n.y))!;
    const path = findPath(state, { x: unit.x, y: unit.y }, goal, 60)!;
    expect(path).not.toBeNull();
    const result = moveUnit(state, unit.id, path.path);
    expect(result.ok).toBe(true);
    expect(result.steps).toBe(1);
    expect(unit.tu).toBeLessThan(startTu);
    expect({ x: unit.x, y: unit.y }).toEqual(path.path[path.path.length - 1]);
  });
});
