import { describe, expect, it } from 'vitest';
import {
  addItem,
  armorValue,
  availableItems,
  canAddItem,
  defaultLoadout,
  ensureLoadout,
  itemCount,
  loadoutWeight,
  removeItem,
  setArmor,
  soldierCapacity
} from '../../src/game/loadout';
import { createBattle } from '../../src/game/battle';
import { createInitialGeo, makeTrainingMission } from '../../src/game/geoscape';
import type { Soldier } from '../../src/game/types';

function soldier(overrides: Partial<Soldier> = {}): Soldier {
  return {
    id: 'soldier-1',
    name: 'Иванов А.',
    rank: 'Рядовой',
    hp: 35,
    maxHp: 35,
    tu: 60,
    accuracy: 60,
    reaction: 45,
    strength: 40,
    armor: 0,
    weaponId: 'rifle',
    missions: 0,
    kills: 0,
    status: 'ok',
    ...overrides
  };
}

describe('Рюкзак бойца', () => {
  it('грузоподъёмность зависит от выносливости', () => {
    expect(soldierCapacity(soldier({ strength: 40 }))).toBe(40);
    expect(soldierCapacity(soldier({ strength: 20 }))).toBe(20);
    expect(soldierCapacity(soldier({ strength: 2 }))).toBe(12);
  });

  it('вес складывается из оружия, брони и предметов', () => {
    const s = ensureLoadout(soldier({ armorId: 'armor_kevlar', items: [{ itemId: 'grenade', count: 2 }] }));
    // винтовка 8 + кевлар 4 + 2 гранаты по 2
    expect(loadoutWeight(s)).toBe(16);
    expect(armorValue(s)).toBe(3);
  });

  it('предмет добавляется и убирается', () => {
    const s = ensureLoadout(soldier());
    expect(addItem(s, 'medkit').ok).toBe(true);
    expect(itemCount(s, 'medkit')).toBe(1);
    expect(addItem(s, 'medkit').ok).toBe(true);
    expect(itemCount(s, 'medkit')).toBe(2);
    expect(removeItem(s, 'medkit')).toBe(true);
    expect(itemCount(s, 'medkit')).toBe(1);
    expect(removeItem(s, 'medkit')).toBe(true);
    expect(itemCount(s, 'medkit')).toBe(0);
    expect(removeItem(s, 'medkit')).toBe(false);
  });

  it('перегруз запрещает добавлять предметы', () => {
    const s = ensureLoadout(soldier({ strength: 12, weaponId: 'heavy_cannon', items: [] }));
    // 12 кг орудия уже заполняют лимит
    const check = canAddItem(s, 'grenade');
    expect(check.ok).toBe(false);
    expect(check.reason).toMatch(/грузоподъём/i);
    expect(addItem(s, 'grenade').ok).toBe(false);
  });

  it('броню можно менять, если хватает сил', () => {
    const s = ensureLoadout(soldier({ strength: 40 }));
    expect(setArmor(s, 'armor_kevlar').ok).toBe(true);
    expect(s.armorId).toBe('armor_kevlar');
    expect(s.armor).toBe(3);
    expect(setArmor(s, 'armor_personal').ok).toBe(true);
    expect(s.armor).toBe(6);
    expect(setArmor(s, 'armor_none').ok).toBe(true);
    expect(s.armor).toBe(0);
  });

  it('склад учитывает исследования и открытое оружие', () => {
    const geo = createInitialGeo(3);
    const base = availableItems(geo).map((item) => item.id);
    expect(base).toContain('armor_none');
    expect(base).toContain('armor_kevlar');
    expect(base).not.toContain('armor_personal');

    const advanced = { ...geo, completedResearch: ['personal_armor'] };
    expect(availableItems(advanced).map((item) => item.id)).toContain('armor_personal');
  });

  it('комплект новобранца содержит гранату и аптечку', () => {
    const loadout = defaultLoadout();
    expect(loadout.armorId).toBe('armor_none');
    expect(loadout.items.map((i) => i.itemId)).toEqual(['grenade', 'medkit']);
  });

  it('ensureLoadout достраивает старые сохранения', () => {
    const legacy = soldier();
    expect(legacy.armorId).toBeUndefined();
    ensureLoadout(legacy);
    expect(legacy.armorId).toBe('armor_none');
    expect(legacy.items).toEqual([]);
  });
});

describe('Снаряжение в бою', () => {
  it('гранаты и аптечки из рюкзака попадают в инвентарь бойца', () => {
    const geo = createInitialGeo(4);
    const troops = geo.soldiers.slice(0, 2).map((s, i) => ({
      ...s,
      id: `u${i}`,
      armorId: 'armor_kevlar',
      items: [
        { itemId: 'grenade', count: 2 },
        { itemId: 'medkit', count: 1 }
      ]
    }));
    const battle = createBattle(makeTrainingMission(4), troops);
    const unit = battle.units.find((u) => u.faction === 'xcom')!;
    const grenades = unit.inventory.find((i) => i.weaponId === 'grenade');
    const medkits = unit.inventory.find((i) => i.weaponId === 'medkit');
    expect(grenades?.ammo).toBe(2);
    expect(medkits?.ammo).toBe(3);
    expect(unit.armor).toBe(3);
  });

  it('запасные магазины увеличивают число перезарядок', () => {
    const geo = createInitialGeo(6);
    const plain = { ...geo.soldiers[0], id: 'plain', weaponId: 'rifle', items: [] };
    const stocked = {
      ...geo.soldiers[1],
      id: 'stocked',
      weaponId: 'rifle',
      items: [{ itemId: 'ammo_rifle', count: 2 }]
    };
    const battle = createBattle(makeTrainingMission(6), [plain, stocked]);
    const plainUnit = battle.units.find((u) => u.id === 'plain')!;
    const stockedUnit = battle.units.find((u) => u.id === 'stocked')!;
    expect(plainUnit.ammoReserve).toBe(1);
    expect(stockedUnit.ammoReserve).toBe(3);
  });
});
