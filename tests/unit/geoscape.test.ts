import { describe, expect, it } from 'vitest';
import {
  advanceTime,
  applyBattleResult,
  availableResearch,
  createInitialGeo,
  hireSoldier,
  makeMission,
  makeTrainingMission,
  promoteSoldier,
  resolveInterception,
  startResearch
} from '../../src/game/geoscape';
import { ALIENS, CRAFT, RESEARCH, WEAPONS, getCraft, getWeapon } from '../../src/game/registry';

describe('Стратегический слой (геоскейп)', () => {
  it('стартовое состояние содержит базу, фонд и отряд', () => {
    const geo = createInitialGeo(1);
    expect(geo.soldiers).toHaveLength(8);
    expect(geo.funds).toBeGreaterThan(0);
    expect(geo.base.name).toContain('X-COM');
    expect(geo.availableCraft).toContain('interceptor');
  });

  it('учебная миссия — 3 Сектоида', () => {
    const mission = makeTrainingMission();
    expect(mission.aliens).toEqual([{ kind: 'sectoid', count: 3 }]);
    expect(mission.turnLimit).toBe(30);
  });

  it('время идёт, за день начисляется финансирование', () => {
    const geo = createInitialGeo(2);
    const fundsBefore = geo.funds;
    const events = advanceTime(geo, 24 * 60);
    expect(geo.time).toBeGreaterThan(Date.UTC(1999, 0, 1));
    expect(geo.funds).toBeGreaterThan(fundsBefore);
    expect(events.some((e) => e.type === 'day_passed')).toBe(true);
  });

  it('исследование требует средств и предпосылок и завершается', () => {
    const geo = createInitialGeo(3);
    geo.funds = 10;
    expect(startResearch(geo, 'alien_alloys')).toBe(false);

    geo.funds = 1_000_000;
    expect(startResearch(geo, 'avenger')).toBe(false); // нет предпосылок
    expect(startResearch(geo, 'alien_alloys')).toBe(true);
    expect(geo.research[0].id).toBe('alien_alloys');

    advanceTime(geo, 60 * 24 * 40);
    expect(geo.completedResearch).toContain('alien_alloys');
  });

  it('«Навигация НЛО» открывает Мстителя', () => {
    const geo = createInitialGeo(4);
    geo.funds = 10_000_000;
    geo.completedResearch.push('alien_alloys');
    expect(startResearch(geo, 'ufo_navigation')).toBe(true);
    advanceTime(geo, 60 * 24 * 60);
    expect(geo.availableCraft).toContain('avenger');
  });

  it('Мститель превосходит перехватчик по характеристикам из оригинала', () => {
    const avenger = getCraft('avenger');
    const interceptor = getCraft('interceptor');
    expect(avenger.maxSpeed).toBe(5400);
    expect(avenger.acceleration).toBe(1200);
    expect(avenger.fuel).toBe(60);
    expect(avenger.weaponPods).toBe(2);
    expect(avenger.damage).toBe(1200);
    expect(avenger.cargo).toBe(26);
    expect(avenger.droneBay).toBe(4);
    expect(avenger.maxSpeed).toBeGreaterThan(interceptor.maxSpeed);
  });

  it('воздушный бой: Мститель сбивает НЛО', () => {
    const geo = createInitialGeo(5);
    geo.contacts.push({
      id: 'ufo-test',
      lat: 50,
      lon: 30,
      speed: 1200,
      size: 'medium',
      detected: true,
      hull: 80,
      maxHull: 80,
      mission: makeMission(77),
      shotDown: false,
      landed: false
    });
    const outcome = resolveInterception(geo, 'avenger', 'ufo-test', 999);
    expect(outcome.result).toBe('win');
    expect(outcome.ufoShotDown).toBe(true);
    expect(geo.contacts[0].shotDown).toBe(true);
    expect(geo.funds).toBeGreaterThan(1_450_000);
  });

  it('результат боя повышает бойца и убирает погибших', () => {
    const geo = createInitialGeo(6);
    const first = geo.soldiers[0];
    const second = geo.soldiers[1];
    first.kills = 1;
    applyBattleResult(geo, {
      missionName: 'Тест',
      victory: true,
      kills: 3,
      losses: 1,
      unitResults: [
        { id: first.id, alive: true, kills: 3 },
        { id: second.id, alive: false, kills: 0 }
      ]
    });
    expect(geo.soldiers.find((s) => s.id === second.id)).toBeUndefined();
    const promoted = geo.soldiers.find((s) => s.id === first.id)!;
    expect(promoted.kills).toBe(4);
    expect(promoted.rank).not.toBe('Рядовой');
    expect(geo.lastBattleResult?.victory).toBe(true);
  });

  it('найм бойца списывает средства', () => {
    const geo = createInitialGeo(7);
    const fundsBefore = geo.funds;
    const soldier = hireSoldier(geo);
    expect(soldier).not.toBeNull();
    expect(geo.soldiers).toHaveLength(9);
    expect(geo.funds).toBe(fundsBefore - 40_000);
  });

  it('звания растут за убийства', () => {
    const geo = createInitialGeo(8);
    const soldier = geo.soldiers[0];
    soldier.kills = 2;
    const hpBefore = soldier.maxHp;
    promoteSoldier(soldier);
    expect(soldier.rank).toBe('Капрал');
    expect(soldier.maxHp).toBe(hpBefore + 2);
  });

  it('доступные исследования фильтруются по предпосылкам', () => {
    const geo = createInitialGeo(9);
    const list = availableResearch(geo).map((r) => r.id);
    expect(list).toContain('sectoid_autopsy');
    expect(list).not.toContain('avenger');
  });
});

describe('Реестр данных и моды', () => {
  it('базовое оружие на месте', () => {
    expect(getWeapon('rifle').ammoMax).toBe(20);
    expect(getWeapon('plasma_rifle').ammoMax).toBe(26);
    expect(getWeapon('heavy_plasma').ammoMax).toBe(35);
  });

  it('мод добавляет лазерную винтовку и Сектоида-командира', () => {
    expect(WEAPONS.some((w) => w.id === 'laser_rifle')).toBe(true);
    expect(ALIENS.some((a) => a.id === 'sectoid_leader')).toBe(true);
    expect(getWeapon('laser_rifle').damage).toBeGreaterThan(getWeapon('rifle').damage);
  });

  it('досье Сектоида содержит русское описание', () => {
    const sectoid = ALIENS.find((a) => a.id === 'sectoid')!;
    expect(sectoid.name).toBe('Сектоид');
    expect(sectoid.ufopedia).toContain('псионическими');
    expect(sectoid.psiAttack).toBe(true);
  });

  it('дерево исследований содержит ключевые узлы', () => {
    const ids = RESEARCH.map((r) => r.id);
    expect(ids).toContain('alien_alloys');
    expect(ids).toContain('ufo_navigation');
    expect(ids).toContain('avenger');
    expect(CRAFT.find((c) => c.id === 'avenger')?.name).toBe('Мститель');
  });
});
