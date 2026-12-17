import { ALIENS, CRAFT, RESEARCH, getResearch } from './registry';
import { defaultLoadout } from './loadout';
import { Rng } from './rng';
import type { GeoState, MissionConfig, Soldier, UfoContact } from './types';

export const BASE_LAT = 55.75;
export const BASE_LON = 37.62;

const NAMES = [
  'Иванов А.',
  'Петров С.',
  'Соколов Д.',
  'Морозов К.',
  'Волков И.',
  'Козлов М.',
  'Новиков П.',
  'Лебедев Р.',
  'Орлов В.',
  'Зайцев Н.',
  'Павлов Е.',
  'Семёнов Г.',
  'Кузнецов Л.',
  'Фёдоров Т.'
];

const RANKS = ['Рядовой', 'Капрал', 'Сержант', 'Лейтенант', 'Капитан', 'Майор', 'Полковник'];

export function createSoldier(index: number, seed = 1): Soldier {
  const rng = new Rng(seed * 977 + index * 31);
  const hp = rng.int(30, 40);
  const tu = rng.int(54, 66);
  return {
    id: `soldier-${index + 1}`,
    name: NAMES[index % NAMES.length],
    rank: RANKS[0],
    hp,
    maxHp: hp,
    tu,
    accuracy: rng.int(50, 72),
    reaction: rng.int(35, 60),
    strength: rng.int(28, 40),
    armor: 0,
    weaponId: index % 4 === 3 ? 'heavy_cannon' : 'rifle',
    ...defaultLoadout(),
    missions: 0,
    kills: 0,
    status: 'ok'
  };
}

/** Начальное состояние стратегического слоя. */
export function createInitialGeo(seed = Date.now()): GeoState {
  const soldiers = Array.from({ length: 8 }, (_, i) => createSoldier(i, 7));
  return {
    time: Date.UTC(1999, 0, 1, 0, 0, 0),
    speed: 0,
    funds: 1_450_000,
    base: {
      name: 'X-COM «Европа»',
      lat: BASE_LAT,
      lon: BASE_LON,
      hangars: 2,
      barracks: 1,
      labs: 1,
      workshops: 1,
      radar: 1,
      alienContainment: 0
    },
    soldiers,
    contacts: [],
    interceptions: [],
    research: [],
    completedResearch: [],
    unlockedWeapons: ['pistol', 'rifle', 'heavy_cannon', 'rocket_launcher', 'grenade', 'medkit'],
    availableCraft: ['interceptor', 'skyranger'],
    engineers: 12,
    scientists: 20,
    score: 0,
    month: 1,
    lastBattleResult: null
  };
}

export function formatGameDate(ms: number): string {
  const d = new Date(ms);
  const months = [
    'января',
    'февраля',
    'марта',
    'апреля',
    'мая',
    'июня',
    'июля',
    'августа',
    'сентября',
    'октября',
    'ноября',
    'декабря'
  ];
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  return `${d.getUTCDate()} ${months[d.getUTCMonth()]} ${d.getUTCFullYear()} г., ${hh}:${mm}`;
}

export function formatMoney(value: number): string {
  return `$${value.toLocaleString('ru-RU')}`;
}

const MISSION_NAMES = [
  'Место крушения НЛО',
  'Разведка поля боя',
  'Зачистка сектора',
  'Аварийный маяк',
  'Зона похищения'
];

export function makeMission(seed: number, kind: MissionConfig['type'] = 'ufo_crash'): MissionConfig {
  const rng = new Rng(seed);
  const alienPool = ['sectoid', 'sectoid', 'muton', 'floater'];
  const alienKind = rng.pick(alienPool);
  const count = rng.int(2, 4);
  return {
    id: `mission-${seed}`,
    name: `${rng.pick(MISSION_NAMES)} #${seed % 1000}`,
    type: kind,
    aliens: [{ kind: alienKind, count }],
    seed,
    turnLimit: 30
  };
}

/** Учебная миссия вертикального среза: 4 бойца против 3 Сектоидов. */
export function makeTrainingMission(seed = 4242): MissionConfig {
  return {
    id: 'mission-training',
    name: 'Учебная миссия: крушение НЛО',
    type: 'ufo_crash',
    aliens: [{ kind: 'sectoid', count: 3 }],
    seed,
    turnLimit: 30
  };
}

/** Генерация НЛО-контакта на глобусе. */
export function spawnUfo(state: GeoState, seed: number): UfoContact {
  const rng = new Rng(seed);
  const lat = rng.int(-55, 65);
  const lon = rng.int(-170, 170);
  const size = rng.pick(['small', 'medium', 'large'] as const);
  const hull = size === 'small' ? 40 : size === 'medium' ? 80 : 140;
  return {
    id: `ufo-${seed}`,
    lat,
    lon,
    speed: rng.int(400, 2200),
    size,
    detected: rng.chance(65),
    hull,
    maxHull: hull,
    mission: makeMission(seed),
    shotDown: false,
    landed: false
  };
}

export function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

export interface TickEvent {
  type: 'ufo_spawned' | 'ufo_detected' | 'research_done' | 'ufo_escaped' | 'day_passed';
  text: string;
}

/** Продвижение игрового времени. Мутирует переданное состояние. */
export function advanceTime(state: GeoState, minutes: number, seed = 12345): TickEvent[] {
  const events: TickEvent[] = [];
  const before = new Date(state.time).getUTCDate();
  state.time += minutes * 60_000;
  const after = new Date(state.time).getUTCDate();
  if (after !== before) {
    state.score += 10;
    events.push({ type: 'day_passed', text: `Наступил новый день. Фонд пополнен.` });
    state.funds += 250_000;
  }

  // Движение НЛО
  for (const ufo of state.contacts) {
    if (ufo.shotDown) continue;
    const step = (ufo.speed / 60) * minutes * 0.02;
    ufo.lat = Math.max(-80, Math.min(80, ufo.lat + step * 0.15));
    ufo.lon = ((ufo.lon + step + 540) % 360) - 180;
    if (!ufo.detected && distanceKm(ufo.lat, ufo.lon, state.base.lat, state.base.lon) < 3500 * state.base.radar) {
      ufo.detected = true;
      events.push({ type: 'ufo_detected', text: `Радар засёк НЛО (${ufo.size === 'small' ? 'малый' : ufo.size === 'medium' ? 'средний' : 'большой'} объект).` });
    }
  }

  // Спавн нового НЛО раз в ~6 часов игрового времени
  const rng = new Rng(Math.floor(state.time / 60_000) + seed);
  if (state.contacts.filter((c) => !c.shotDown).length < 3 && rng.chance(Math.min(35, minutes * 0.12))) {
    const ufo = spawnUfo(state, Math.floor(state.time / 60_000));
    state.contacts.push(ufo);
    if (ufo.detected) {
      events.push({ type: 'ufo_detected', text: 'Радар засёк новую цель.' });
    }
  }

  // Исследования
  for (const project of state.research) {
    if (!project.active) continue;
    const speed = 1 + (project.scientists / 20) * 0.5;
    project.daysLeft = Math.max(0, project.daysLeft - (minutes / 1440) * speed);
    if (project.daysLeft <= 0) {
      const def = getResearch(project.id);
      if (def) {
        state.completedResearch.push(def.id);
        for (const unlock of def.unlocks) {
          if (unlock === 'plasma_rifle_build') state.unlockedWeapons.push('plasma_rifle');
          if (unlock === 'heavy_plasma') state.unlockedWeapons.push('heavy_plasma');
          if (unlock === 'avenger') {
            if (!state.availableCraft.includes('avenger')) state.availableCraft.push('avenger');
          }
          if (unlock === 'armor_build') {
            state.soldiers.forEach((s) => (s.armor = Math.max(s.armor, 12)));
          }
        }
        state.unlockedWeapons = [...new Set(state.unlockedWeapons)];
        state.score += 50;
        events.push({ type: 'research_done', text: `Исследование завершено: ${def.name}.` });
      }
      project.active = false;
    }
  }
  return events;
}

export function startResearch(state: GeoState, id: string): boolean {
  const def = getResearch(id);
  if (!def) return false;
  if (state.completedResearch.includes(id)) return false;
  if (state.research.some((r) => r.id === id && r.active)) return false;
  if (def.requires.some((req) => !state.completedResearch.includes(req))) return false;
  if (state.funds < def.cost) return false;
  state.funds -= def.cost;
  state.research.push({ id, daysLeft: def.days, scientists: state.scientists, active: true });
  return true;
}

export function availableResearch(state: GeoState) {
  return RESEARCH.filter(
    (r) =>
      !state.completedResearch.includes(r.id) &&
      !state.research.some((p) => p.id === r.id && p.active) &&
      r.requires.every((req) => state.completedResearch.includes(req))
  );
}

export interface InterceptionResult {
  result: 'win' | 'lose';
  log: string[];
  ufoShotDown: boolean;
}

/** Воздушный бой: перехватчик против НЛО. */
export function resolveInterception(state: GeoState, craftId: string, ufoId: string, seed: number): InterceptionResult {
  const craft = CRAFT.find((c) => c.id === craftId) ?? CRAFT[0];
  const ufo = state.contacts.find((c) => c.id === ufoId);
  const log: string[] = [];
  if (!ufo) return { result: 'lose', log: ['Цель потеряна.'], ufoShotDown: false };
  const rng = new Rng(seed);
  let ufoHull = ufo.hull;
  let craftHull = craft.hull;
  let rounds = 0;
  log.push(`${craft.name} вступает в бой с НЛО (${ufo.size === 'small' ? 'малый' : ufo.size === 'medium' ? 'средний' : 'большой'} класс).`);
  while (ufoHull > 0 && craftHull > 0 && rounds < 12) {
    rounds++;
    const craftDamage = Math.round(craft.damage * (0.35 + rng.float() * 0.5));
    ufoHull -= craftDamage;
    log.push(`Залп ${rounds}: нанесено ${craftDamage} урона корпусу НЛО (осталось ${Math.max(0, ufoHull)}).`);
    if (ufoHull <= 0) break;
    const ufoDamage = Math.round((ufo.maxHull / 3) * (0.5 + rng.float() * 0.8));
    craftHull -= ufoDamage;
    log.push(`Ответный огонь НЛО: ${ufoDamage} урона (корпус ${Math.max(0, craftHull)}).`);
  }
  if (ufoHull <= 0) {
    ufo.shotDown = true;
    ufo.hull = 0;
    ufo.landed = true;
    state.score += 40;
    state.funds += 60_000;
    log.push('НЛО сбит! Место падения доступно для высадки.');
    return { result: 'win', log, ufoShotDown: true };
  }
  log.push('НЛО ушёл из зоны перехвата. Перехватчик возвращается на базу.');
  return { result: 'lose', log, ufoShotDown: false };
}

export function promoteSoldier(soldier: Soldier): void {
  const idx = RANKS.indexOf(soldier.rank);
  const need = (idx + 1) * 2;
  if (soldier.kills >= need && idx < RANKS.length - 1) {
    soldier.rank = RANKS[idx + 1];
    soldier.maxHp += 2;
    soldier.hp = soldier.maxHp;
    soldier.accuracy += 2;
    soldier.reaction += 2;
    soldier.tu += 1;
  }
}

export function hireSoldier(state: GeoState): Soldier | null {
  const cost = 40_000;
  if (state.funds < cost) return null;
  const index = state.soldiers.length;
  const soldier = createSoldier(index, 11);
  state.funds -= cost;
  state.soldiers.push(soldier);
  return soldier;
}

/** Применение результата боя к стратегическому слою. */
export function applyBattleResult(
  state: GeoState,
  payload: {
    missionName: string;
    victory: boolean;
    kills: number;
    losses: number;
    unitResults: { id: string; alive: boolean; kills: number }[];
  }
): void {
  state.lastBattleResult = {
    missionName: payload.missionName,
    victory: payload.victory,
    kills: payload.kills,
    losses: payload.losses
  };
  for (const result of payload.unitResults) {
    const soldier = state.soldiers.find((s) => s.id === result.id);
    if (!soldier) continue;
    soldier.missions++;
    soldier.kills += result.kills;
    if (!result.alive) {
      soldier.status = 'dead';
      soldier.hp = 0;
    } else {
      promoteSoldier(soldier);
    }
  }
  state.funds += payload.victory ? 220_000 : 40_000;
  state.score += payload.victory ? 100 : -20;
  if (payload.victory) {
    state.unlockedWeapons = [...new Set([...state.unlockedWeapons, 'plasma_pistol'])];
  }
  state.soldiers = state.soldiers.filter((s) => s.status !== 'dead');
  state.contacts = state.contacts.filter((c) => !(c.landed && c.shotDown));
}

export function aliensForDossier() {
  return ALIENS;
}
