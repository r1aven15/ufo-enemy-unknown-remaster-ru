import { describe, expect, it } from 'vitest';
import { createBattle } from '../../src/game/battle';
import { coverBonus, hasLineOfSight, linePoints } from '../../src/game/los';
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

describe('Линия видимости', () => {
  it('возвращает все точки луча', () => {
    const pts = linePoints(0, 0, 3, 0);
    expect(pts).toHaveLength(4);
    expect(pts[0]).toEqual({ x: 0, y: 0 });
    expect(pts[3]).toEqual({ x: 3, y: 0 });
  });

  it('видит соседнюю клетку и не видит сквозь стену', () => {
    const state = createBattle(makeTrainingMission(11), roster());
    const unit = state.units.find((u) => u.faction === 'xcom')!;
    expect(hasLineOfSight(state, unit.x, unit.y, unit.x + 1, unit.y)).toBe(true);

    // Ищем стену и проверяем, что она блокирует луч с двух сторон.
    let wall: { x: number; y: number } | null = null;
    for (let y = 0; y < state.height && !wall; y++) {
      for (let x = 0; x < state.width && !wall; x++) {
        if (state.tiles[y][x].object === 'wall') wall = { x, y };
      }
    }
    expect(wall).not.toBeNull();
    expect(hasLineOfSight(state, wall!.x - 2, wall!.y, wall!.x + 2, wall!.y)).toBe(false);
  });

  it('укрытие за ящиком снижает шанс попадания', () => {
    const state = createBattle(makeTrainingMission(12), roster());
    const shooter = state.units.find((u) => u.faction === 'xcom')!;
    const target = state.units.find((u) => u.faction === 'alien')!;
    const before = coverBonus(state, shooter, target);
    target.stance = 'crouch';
    expect(coverBonus(state, shooter, target)).toBeGreaterThanOrEqual(before);
    expect(coverBonus(state, shooter, target)).toBeLessThanOrEqual(45);
  });
});
