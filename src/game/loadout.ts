import { ITEMS, findItem, getWeapon } from './registry';
import type { GeoState, ItemDef, Soldier, SoldierItem } from './types';

/** Броня по умолчанию: обычная полевая форма. */
export const DEFAULT_ARMOR = 'armor_none';

/** Грузоподъёмность бойца в килограммах. */
export function soldierCapacity(soldier: Soldier): number {
  return Math.max(12, Math.round(soldier.strength));
}

export function soldierArmorId(soldier: Soldier): string {
  return soldier.armorId ?? DEFAULT_ARMOR;
}

export function soldierItems(soldier: Soldier): SoldierItem[] {
  return soldier.items ?? [];
}

export function armorDef(soldier: Soldier): ItemDef | undefined {
  return findItem(soldierArmorId(soldier));
}

export function armorValue(soldier: Soldier): number {
  return armorDef(soldier)?.armor ?? 0;
}

export function itemWeight(itemId: string): number {
  return findItem(itemId)?.weight ?? 0;
}

/** Полная масса снаряжения: оружие + броня + рюкзак. */
export function loadoutWeight(soldier: Soldier, weaponId = soldier.weaponId): number {
  const weapon = getWeapon(weaponId);
  const armor = armorDef(soldier);
  const backpack = soldierItems(soldier).reduce((sum, entry) => sum + itemWeight(entry.itemId) * entry.count, 0);
  return Math.round((weapon.weight + (armor?.weight ?? 0) + backpack) * 10) / 10;
}

export function itemCount(soldier: Soldier, itemId: string): number {
  return soldierItems(soldier).find((entry) => entry.itemId === itemId)?.count ?? 0;
}

/** Предметы, доступные на складе базы с учётом открытых технологий. */
export function availableItems(geo: GeoState): ItemDef[] {
  const researched = new Set(geo.completedResearch ?? []);
  const unlocked = new Set(geo.unlockedWeapons ?? []);
  return ITEMS.filter((item) => {
    if (item.requires && !researched.has(item.requires)) return false;
    if (item.kind === 'ammo' && item.ammoFor && !unlocked.has(item.ammoFor)) return false;
    return true;
  });
}

/** Проверка: поместится ли предмет в рюкзак. */
export function canAddItem(soldier: Soldier, itemId: string, count = 1): { ok: boolean; reason?: string } {
  const item = findItem(itemId);
  if (!item) return { ok: false, reason: 'Неизвестный предмет' };
  if (item.kind === 'armor') return { ok: false, reason: 'Броня надевается отдельно' };
  const free = soldierCapacity(soldier) - loadoutWeight(soldier);
  if (item.weight * count > free + 0.001) {
    return { ok: false, reason: 'Не хватает грузоподъёмности' };
  }
  return { ok: true };
}

/** Кладёт предмет в рюкзак. */
export function addItem(soldier: Soldier, itemId: string, count = 1): { ok: boolean; reason?: string } {
  const check = canAddItem(soldier, itemId, count);
  if (!check.ok) return check;
  const items = soldier.items ?? [];
  const existing = items.find((entry) => entry.itemId === itemId);
  if (existing) existing.count += count;
  else items.push({ itemId, count });
  soldier.items = items;
  return { ok: true };
}

/** Убирает предмет из рюкзака. */
export function removeItem(soldier: Soldier, itemId: string, count = 1): boolean {
  const items = soldier.items ?? [];
  const index = items.findIndex((entry) => entry.itemId === itemId);
  if (index < 0) return false;
  const entry = items[index];
  entry.count -= count;
  if (entry.count <= 0) items.splice(index, 1);
  soldier.items = items;
  return true;
}

/** Надевает броню (с проверкой грузоподъёмности). */
export function setArmor(soldier: Soldier, armorId: string): { ok: boolean; reason?: string } {
  const armor = findItem(armorId);
  if (!armor || armor.kind !== 'armor') return { ok: false, reason: 'Неизвестная броня' };
  const withoutArmor = loadoutWeight(soldier) - (armorDef(soldier)?.weight ?? 0);
  if (withoutArmor + armor.weight > soldierCapacity(soldier) + 0.001) {
    return { ok: false, reason: 'Броня слишком тяжёлая для текущего рюкзака' };
  }
  soldier.armorId = armorId;
  soldier.armor = armor.armor ?? 0;
  return { ok: true };
}

/** Достраивает поля снаряжения у старых сохранений и бойцов без рюкзака. */
export function ensureLoadout(soldier: Soldier): Soldier {
  if (!soldier.armorId) soldier.armorId = DEFAULT_ARMOR;
  if (!soldier.items) soldier.items = [];
  const armor = armorDef(soldier);
  if (armor) soldier.armor = armor.armor ?? 0;
  return soldier;
}

/** Боевой комплект по умолчанию для новобранца. */
export function defaultLoadout(): { armorId: string; items: SoldierItem[] } {
  return {
    armorId: DEFAULT_ARMOR,
    items: [
      { itemId: 'grenade', count: 1 },
      { itemId: 'medkit', count: 1 }
    ]
  };
}
