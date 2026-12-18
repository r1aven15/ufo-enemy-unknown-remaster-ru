import { describe, expect, it } from 'vitest';
import {
  alienAct,
  beginPlayerTurn,
  checkOutcome,
  createBattle,
  endPlayerTurn,
  explode,
  fire,
  hitChance,
  livingUnits,
  moveUnit,
  reloadWeapon,
  throwGrenade,
  toggleCrouch,
  useMedkit
} from '../../src/game/battle';
import { makeTrainingMission } from '../../src/game/geoscape';
import { isPassable } from '../../src/game/pathfinding';
import { Rng } from '../../src/game/rng';
import type { BattleState, Soldier } from '../../src/game/types';

const roster = (): Soldier[] =>
  Array.from({ length: 4 }, (_, i) => ({
    id: `s${i}`,
    name: `Боец ${i}`,
    rank: 'Рядовой',
    hp: 40,
    maxHp: 40,
    tu: 60,
    accuracy: 65,
    reaction: 50,
    strength: 30,
    armor: 0,
    armorId: 'armor_none',
    weaponId: 'rifle',
    // стандартный комплект: граната и аптечка
    items: [
      { itemId: 'grenade', count: 1 },
      { itemId: 'medkit', count: 1 }
    ],
    missions: 0,
    kills: 0,
    status: 'ok' as const
  }));

/** ГПСЧ, который всегда «попадает» — для детерминированных проверок. */
const alwaysHit = { chance: () => true, float: () => 0.9, int: (a: number) => a, pick: <T,>(a: T[]) => a[0] } as unknown as Rng;
const alwaysMiss = { chance: () => false, float: () => 0.1, int: (a: number) => a, pick: <T,>(a: T[]) => a[0] } as unknown as Rng;

function placeAdjacent(state: BattleState) {
  const soldier = state.units.find((u) => u.faction === 'xcom')!;
  const alien = state.units.find((u) => u.faction === 'alien')!;
  alien.x = soldier.x + 1;
  alien.y = soldier.y;
  state.tiles[alien.y][alien.x].walkable = true;
  state.tiles[alien.y][alien.x].object = 'none';
  state.tiles[alien.y][alien.x].opaque = false;
  state.selectedId = soldier.id;
  return { soldier, alien };
}

describe('Боевая система', () => {
  it('создаёт бой 4 против 3 с корректными фракциями', () => {
    const state = createBattle(makeTrainingMission(1), roster());
    expect(state.units.filter((u) => u.faction === 'xcom')).toHaveLength(4);
    expect(state.units.filter((u) => u.faction === 'alien')).toHaveLength(3);
    expect(state.phase).toBe('player');
    expect(state.turn).toBe(1);
    expect(state.selectedId).toBeTruthy();
  });

  it('попадание наносит урон и снимает патрон', () => {
    const state = createBattle(makeTrainingMission(2), roster());
    const { soldier, alien } = placeAdjacent(state);
    const hpBefore = alien.hp;
    const ammoBefore = soldier.ammo;
    const outcome = fire(state, soldier.id, alien.id, 'snap', alwaysHit);
    expect(outcome.ok).toBe(true);
    expect(outcome.hits).toBe(1);
    expect(alien.hp).toBeLessThan(hpBefore);
    expect(soldier.ammo).toBe(ammoBefore - 1);
    expect(soldier.tu).toBeLessThan(60);
  });

  it('промах не наносит урон', () => {
    const state = createBattle(makeTrainingMission(3), roster());
    const { soldier, alien } = placeAdjacent(state);
    const hpBefore = alien.hp;
    const outcome = fire(state, soldier.id, alien.id, 'aimed', alwaysMiss);
    expect(outcome.ok).toBe(true);
    expect(outcome.hits).toBe(0);
    expect(alien.hp).toBe(hpBefore);
  });

  it('нельзя стрелять по своим', () => {
    const state = createBattle(makeTrainingMission(4), roster());
    const a = state.units.find((u) => u.faction === 'xcom')!;
    const b = state.units.filter((u) => u.faction === 'xcom')[1];
    const outcome = fire(state, a.id, b.id, 'snap', alwaysHit);
    expect(outcome.ok).toBe(false);
    expect(outcome.reason).toBe('Свой среди своих');
  });

  it('нет патронов — выстрел невозможен', () => {
    const state = createBattle(makeTrainingMission(5), roster());
    const { soldier, alien } = placeAdjacent(state);
    soldier.ammo = 0;
    const outcome = fire(state, soldier.id, alien.id, 'snap', alwaysHit);
    expect(outcome.ok).toBe(false);
    expect(outcome.reason).toBe('Нет патронов');
    expect(reloadWeapon(state, soldier.id)).toBe(true);
    expect(soldier.ammo).toBe(20);
  });

  it('точность прицельного выстрела выше навскидку', () => {
    const state = createBattle(makeTrainingMission(6), roster());
    const { soldier, alien } = placeAdjacent(state);
    const snap = hitChance(state, soldier, alien, 'snap');
    const aimed = hitChance(state, soldier, alien, 'aimed');
    expect(aimed).toBeGreaterThan(snap);
    expect(aimed).toBeLessThanOrEqual(98);
  });

  it('уничтожение всех пришельцев даёт победу', () => {
    const state = createBattle(makeTrainingMission(7), roster());
    for (const alien of livingUnits(state, 'alien')) {
      alien.hp = 1;
      const soldier = state.units.find((u) => u.faction === 'xcom')!;
      alien.x = soldier.x + 1;
      alien.y = soldier.y;
      state.tiles[alien.y][alien.x].walkable = true;
      state.tiles[alien.y][alien.x].object = 'none';
      fire(state, soldier.id, alien.id, 'aimed', alwaysHit);
      soldier.ammo = 20;
      soldier.tu = 60;
    }
    expect(state.phase).toBe('victory');
    expect(state.stats.kills).toBe(3);
  });

  it('гибель отряда даёт поражение', () => {
    const state = createBattle(makeTrainingMission(8), roster());
    for (const soldier of livingUnits(state, 'xcom')) {
      soldier.hp = 1;
      soldier.alive = false;
    }
    checkOutcome(state);
    expect(state.phase).toBe('defeat');
  });

  it('взрыв разрушает укрытие и ранит бойцов', () => {
    const state = createBattle(makeTrainingMission(9), roster());
    const soldier = state.units.find((u) => u.faction === 'xcom')!;
    // Ставим ящик рядом и взрываем.
    const tx = soldier.x + 1;
    const ty = soldier.y;
    state.tiles[ty][tx].object = 'crate';
    state.tiles[ty][tx].hp = 30;
    state.tiles[ty][tx].walkable = false;
    const hpBefore = soldier.hp;
    explode(state, tx, ty, 2, 70, alwaysHit);
    expect(state.tiles[ty][tx].object).toBe('none');
    expect(soldier.hp).toBeLessThan(hpBefore);
  });

  it('граната расходуется и бросается в пределах дальности', () => {
    const state = createBattle(makeTrainingMission(10), roster());
    const soldier = state.units.find((u) => u.faction === 'xcom')!;
    const grenade = soldier.inventory.find((i) => i.weaponId === 'grenade');
    expect(grenade).toBeTruthy();
    const outcome = throwGrenade(state, soldier.id, soldier.x + 2, soldier.y, alwaysHit);
    expect(outcome.ok).toBe(true);
    expect(grenade!.ammo).toBe(0);
  });

  it('аптечка лечит и расходуется', () => {
    const state = createBattle(makeTrainingMission(11), roster());
    const soldier = state.units.find((u) => u.faction === 'xcom')!;
    soldier.hp = 10;
    const kit = soldier.inventory.find((i) => i.weaponId === 'medkit')!;
    expect(useMedkit(state, soldier.id)).toBe(true);
    expect(soldier.hp).toBeGreaterThan(10);
    expect(kit.ammo).toBe(2);
  });

  it('приседание повышает точность и стоит TU', () => {
    const state = createBattle(makeTrainingMission(12), roster());
    const { soldier, alien } = placeAdjacent(state);
    const before = hitChance(state, soldier, alien, 'snap');
    const tuBefore = soldier.tu;
    expect(toggleCrouch(state, soldier.id)).toBe(true);
    expect(soldier.stance).toBe('crouch');
    expect(soldier.tu).toBe(tuBefore - 4);
    expect(hitChance(state, soldier, alien, 'snap')).toBeGreaterThan(before);
  });

  it('реакционный огонь срабатывает при движении в зоне видимости', () => {
    const state = createBattle(makeTrainingMission(13), roster());
    const { soldier, alien } = placeAdjacent(state);
    alien.reaction = 90;
    alien.tu = 54;
    const hpBefore = soldier.hp;
    const candidates = [
      { x: soldier.x, y: soldier.y - 1 },
      { x: soldier.x, y: soldier.y + 1 },
      { x: soldier.x - 1, y: soldier.y }
    ];
    const step = candidates.find((c) => isPassable(state, c.x, c.y, soldier.id))!;
    const result = moveUnit(state, soldier.id, [step], alwaysHit);
    expect(result.ok).toBe(true);
    expect(result.reactionShots).toBeGreaterThan(0);
    expect(soldier.hp).toBeLessThan(hpBefore);
  });

  it('ИИ пришельцев стреляет по видимым целям', () => {
    const state = createBattle(makeTrainingMission(14), roster());
    const { soldier, alien } = placeAdjacent(state);
    endPlayerTurn(state);
    const hpBefore = soldier.hp;
    const result = alienAct(state, alien.id, alwaysHit);
    expect(state.phase).toBe('alien');
    expect(result.shots.length + (result.psi ? 1 : 0)).toBeGreaterThan(0);
    if (result.shots.length > 0) expect(soldier.hp).toBeLessThan(hpBefore);
  });

  it('смена хода восстанавливает TU и увеличивает номер хода', () => {
    const state = createBattle(makeTrainingMission(15), roster());
    const soldier = state.units.find((u) => u.faction === 'xcom')!;
    soldier.tu = 5;
    endPlayerTurn(state);
    beginPlayerTurn(state);
    expect(state.phase).toBe('player');
    expect(state.turn).toBe(2);
    expect(soldier.tu).toBe(soldier.maxTu);
  });

  it('превышение лимита ходов даёт поражение', () => {
    const state = createBattle(makeTrainingMission(16), roster());
    state.turn = state.mission.turnLimit;
    beginPlayerTurn(state);
    expect(state.phase).toBe('defeat');
  });
});
