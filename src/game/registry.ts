import weaponsBase from '../data/base/weapons.json';
import aliensBase from '../data/base/aliens.json';
import craftBase from '../data/base/craft.json';
import researchBase from '../data/base/research.json';
import itemsBase from '../data/base/items.json';
import remasterMod from '../data/mods/ufo-remaster-pack.json';
import type { AlienDef, CraftDef, ItemDef, ResearchDef, WeaponDef } from './types';

export interface ModPack {
  id: string;
  name: string;
  version: string;
  description?: string;
  weapons?: WeaponDef[];
  aliens?: AlienDef[];
  craft?: CraftDef[];
  research?: ResearchDef[];
  items?: ItemDef[];
}

/** Слияние базовых данных с модами: мод с тем же id переопределяет запись. */
export function mergeById<T extends { id: string }>(base: T[], extra: T[] = []): T[] {
  const map = new Map<string, T>();
  for (const item of base) map.set(item.id, item);
  for (const item of extra) map.set(item.id, { ...(map.get(item.id) ?? ({} as T)), ...item });
  return [...map.values()];
}

const mods: ModPack[] = [remasterMod as ModPack];

export const WEAPONS: WeaponDef[] = mergeById(
  weaponsBase as WeaponDef[],
  mods.flatMap((m) => m.weapons ?? [])
);
export const ALIENS: AlienDef[] = mergeById(
  aliensBase as AlienDef[],
  mods.flatMap((m) => m.aliens ?? [])
);
export const CRAFT: CraftDef[] = mergeById(
  craftBase as CraftDef[],
  mods.flatMap((m) => m.craft ?? [])
);
export const RESEARCH: ResearchDef[] = mergeById(
  researchBase as ResearchDef[],
  mods.flatMap((m) => m.research ?? [])
);
export const ITEMS: ItemDef[] = mergeById(
  itemsBase as ItemDef[],
  mods.flatMap((m) => m.items ?? [])
);

/** Броня, которую можно надеть (без «пустой» брони). */
export const ARMORS: ItemDef[] = ITEMS.filter((item) => item.kind === 'armor');

export const MODS = mods;

export function getWeapon(id: string): WeaponDef {
  const w = WEAPONS.find((item) => item.id === id);
  if (!w) throw new Error(`Неизвестное оружие: ${id}`);
  return w;
}
export function getAlien(id: string): AlienDef {
  const a = ALIENS.find((item) => item.id === id);
  if (!a) throw new Error(`Неизвестный пришелец: ${id}`);
  return a;
}
export function getCraft(id: string): CraftDef {
  const c = CRAFT.find((item) => item.id === id);
  if (!c) throw new Error(`Неизвестный корабль: ${id}`);
  return c;
}
export function getResearch(id: string): ResearchDef | undefined {
  return RESEARCH.find((item) => item.id === id);
}

export function getItem(id: string): ItemDef {
  const item = ITEMS.find((entry) => entry.id === id);
  if (!item) throw new Error(`Неизвестный предмет: ${id}`);
  return item;
}

export function findItem(id: string): ItemDef | undefined {
  return ITEMS.find((entry) => entry.id === id);
}
