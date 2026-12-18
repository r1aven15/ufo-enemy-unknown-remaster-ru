import { create } from 'zustand';
import { get, set as idbSet, del as idbDel } from 'idb-keyval';
import type { BattleState, GeoState, MissionConfig, Soldier } from '../game/types';
import {
  alienAct,
  beginPlayerTurn,
  cloneBattle,
  createBattle,
  endPlayerTurn,
  fire as engineFire,
  moveUnit,
  reloadWeapon,
  selectUnit as engineSelect,
  switchWeapon,
  throwGrenade,
  toggleCrouch,
  unitById,
  updateVision,
  useMedkit
} from '../game/battle';
import { findPath } from '../game/pathfinding';
import { getWeapon } from '../game/registry';
import { addItem, ensureLoadout, loadoutWeight, removeItem, setArmor, soldierCapacity } from '../game/loadout';
import {
  advanceTime,
  applyBattleResult,
  createInitialGeo,
  hireSoldier,
  makeTrainingMission,
  resolveInterception,
  startResearch
} from '../game/geoscape';

export type Screen = 'menu' | 'geoscape' | 'battle';
export type Panel =
  | null
  | 'base'
  | 'research'
  | 'soldiers'
  | 'ufopedia'
  | 'avenger'
  | 'inventory'
  | 'loadout'
  | 'log'
  | 'mods'
  | 'interception'
  | 'help';

export interface BattleFxEvent {
  id: number;
  type: 'shot' | 'explosion' | 'psi' | 'move';
  from?: { x: number; y: number };
  to?: { x: number; y: number };
  hit?: boolean;
}

const SAVE_KEY = 'ufo-remaster-save-v1';

interface GameStore {
  screen: Screen;
  panel: Panel;
  /** Боец, чей рюкзак открыт. */
  loadoutSoldierId: string | null;
  geo: GeoState;
  battle: BattleState | null;
  toasts: { id: number; text: string; type: 'info' | 'warn' | 'good' }[];
  events: BattleFxEvent[];
  alienQueue: string[];
  lastInterception: { craftName: string; ufoId: string; log: string[]; result: 'win' | 'lose' } | null;
  selectedDossier: string;
  hasSave: boolean;
  busy: boolean;

  newGame: () => void;
  goToMenu: () => void;
  setPanel: (p: Panel) => void;
  setDossier: (id: string) => void;
  pushToast: (text: string, type?: 'info' | 'warn' | 'good') => void;
  dismissToast: (id: number) => void;

  setSpeed: (speed: number) => void;
  tickGeo: (minutes: number) => void;
  startTrainingMission: () => void;
  startUfoMission: (ufoId: string) => void;
  launchInterception: (ufoId: string, craftId?: string) => void;
  closeInterception: () => void;
  doResearch: (id: string) => void;
  hire: () => void;
  setSoldierWeapon: (soldierId: string, weaponId: string) => void;
  openLoadout: (soldierId: string) => void;
  equipArmor: (soldierId: string, armorId: string) => void;
  addItemToSoldier: (soldierId: string, itemId: string) => void;
  removeItemFromSoldier: (soldierId: string, itemId: string) => void;

  selectUnit: (id: string) => void;
  moveSelectedTo: (x: number, y: number) => void;
  fireAt: (targetId: string, mode: 'snap' | 'aimed' | 'auto') => void;
  throwGrenadeAt: (x: number, y: number) => void;
  crouch: () => void;
  reload: () => void;
  swapWeapon: (weaponId: string) => void;
  heal: () => void;
  endTurn: () => void;
  beginAlienTurn: () => void;
  actNextAlien: () => void;
  finishAlienTurn: () => void;
  finishBattle: () => void;
  consumeEvents: () => void;
  autosave: () => Promise<void>;
  loadSave: () => Promise<boolean>;
  checkSave: () => Promise<void>;
}

let toastSeq = 0;
let eventSeq = 0;

export const useGame = create<GameStore>()((set, getState) => ({
  screen: 'menu',
  panel: null,
  loadoutSoldierId: null,
  geo: createInitialGeo(),
  battle: null,
  toasts: [],
  events: [],
  alienQueue: [],
  lastInterception: null,
  selectedDossier: 'sectoid',
  hasSave: false,
  busy: false,

  newGame: () => {
    set({
      screen: 'geoscape',
      geo: createInitialGeo(),
      battle: null,
      panel: null,
      alienQueue: [],
      lastInterception: null
    });
    getState().pushToast('Операция «Мститель» началась. База X-COM «Европа» на связи.', 'good');
  },

  goToMenu: () => set({ screen: 'menu', panel: null, battle: null }),

  setPanel: (panel) => set({ panel }),

  setDossier: (id) => set({ selectedDossier: id }),

  pushToast: (text, type = 'info') => {
    const id = ++toastSeq;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { id, text, type }] }));
    setTimeout(() => getState().dismissToast(id), 4200);
  },

  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

  setSpeed: (speed) => set((s) => ({ geo: { ...s.geo, speed } })),

  tickGeo: (minutes) => {
    const geo = structuredClone(getState().geo);
    const events = advanceTime(geo, minutes);
    set({ geo });
    for (const event of events) {
      getState().pushToast(event.text, event.type === 'research_done' ? 'good' : 'info');
    }
  },

  startTrainingMission: () => {
    const geo = structuredClone(getState().geo);
    const roster = geo.soldiers.filter((s) => s.status !== 'dead').slice(0, 4);
    if (roster.length === 0) {
      getState().pushToast('Нет бойцов для вылета!', 'warn');
      return;
    }
    const mission: MissionConfig = makeTrainingMission(4242 + geo.score);
    const battle = createBattle(mission, roster);
    set({ battle, screen: 'battle', panel: null, events: [] });
    getState().pushToast(`Отряд вылетел на задание: ${mission.name}`, 'good');
  },

  startUfoMission: (ufoId) => {
    const geo = structuredClone(getState().geo);
    const ufo = geo.contacts.find((c) => c.id === ufoId);
    if (!ufo) return;
    const roster = geo.soldiers.filter((s) => s.status !== 'dead').slice(0, 4);
    if (roster.length === 0) {
      getState().pushToast('Нет бойцов для вылета!', 'warn');
      return;
    }
    const mission: MissionConfig = { ...ufo.mission, name: `Обломки НЛО: ${ufo.mission.name}` };
    const battle = createBattle(mission, roster);
    set({ battle, screen: 'battle', panel: null, events: [] });
  },

  launchInterception: (ufoId, craftId = 'interceptor') => {
    const geo = structuredClone(getState().geo);
    const ufo = geo.contacts.find((c) => c.id === ufoId);
    if (!ufo) return;
    const outcome = resolveInterception(geo, craftId, ufoId, Math.floor(geo.time / 1000) + geo.score);
    const craftName = craftId === 'avenger' ? 'Мститель' : 'Перехватчик';
    set({
      geo,
      panel: 'interception',
      lastInterception: { craftName, ufoId, log: outcome.log, result: outcome.result }
    });
    if (outcome.result === 'win') {
      getState().pushToast('НЛО сбит. Доступна миссия на месте падения.', 'good');
    }
  },

  closeInterception: () => set({ panel: null, lastInterception: null }),

  doResearch: (id) => {
    const geo = structuredClone(getState().geo);
    if (startResearch(geo, id)) {
      set({ geo });
      getState().pushToast('Исследование запущено.', 'good');
    } else {
      getState().pushToast('Недостаточно средств или условий для исследования.', 'warn');
    }
  },

  setSoldierWeapon: (soldierId, weaponId) => {
    const geo = structuredClone(getState().geo);
    if (!geo.unlockedWeapons.includes(weaponId)) return;
    const soldier = geo.soldiers.find((s) => s.id === soldierId);
    if (!soldier) return;
    if (loadoutWeight(soldier, weaponId) > soldierCapacity(soldier)) {
      getState().pushToast(`${soldier.name}: не хватает сил на ${getWeapon(weaponId).name}.`, 'warn');
      return;
    }
    soldier.weaponId = weaponId;
    set({ geo });
    getState().autosave();
    getState().pushToast(`${soldier.name}: назначено «${getWeapon(weaponId).name}».`, 'good');
  },

  openLoadout: (soldierId) => {
    set({ panel: 'loadout', loadoutSoldierId: soldierId });
  },

  equipArmor: (soldierId, armorId) => {
    const geo = structuredClone(getState().geo);
    const soldier = geo.soldiers.find((s) => s.id === soldierId);
    if (!soldier) return;
    const result = setArmor(soldier, armorId);
    if (!result.ok) {
      getState().pushToast(result.reason ?? 'Не удалось надеть броню.', 'warn');
      return;
    }
    set({ geo });
    getState().autosave();
    getState().pushToast(`${soldier.name}: надета ${armorId === 'armor_none' ? 'полевая форма' : 'броня'}.`, 'good');
  },

  addItemToSoldier: (soldierId, itemId) => {
    const geo = structuredClone(getState().geo);
    const soldier = geo.soldiers.find((s) => s.id === soldierId);
    if (!soldier) return;
    const result = addItem(soldier, itemId);
    if (!result.ok) {
      getState().pushToast(result.reason ?? 'Не удалось положить предмет.', 'warn');
      return;
    }
    set({ geo });
    getState().autosave();
  },

  removeItemFromSoldier: (soldierId, itemId) => {
    const geo = structuredClone(getState().geo);
    const soldier = geo.soldiers.find((s) => s.id === soldierId);
    if (!soldier) return;
    if (removeItem(soldier, itemId)) {
      set({ geo });
      getState().autosave();
    }
  },

  hire: () => {
    const geo = structuredClone(getState().geo);
    const soldier = hireSoldier(geo);
    if (soldier) {
      set({ geo });
      getState().pushToast(`Нанят боец: ${soldier.name}`, 'good');
    } else {
      getState().pushToast('Недостаточно средств для найма.', 'warn');
    }
  },

  selectUnit: (id) => {
    const battle = getState().battle;
    if (!battle) return;
    const draft = cloneBattle(battle);
    engineSelect(draft, id);
    set({ battle: draft });
  },

  moveSelectedTo: (x, y) => {
    const battle = getState().battle;
    if (!battle || battle.phase !== 'player') return;
    const unit = unitById(battle, battle.selectedId);
    if (!unit) return;
    const path = findPath(battle, { x: unit.x, y: unit.y }, { x, y }, unit.tu);
    if (!path || path.path.length === 0) {
      getState().pushToast('Туда не добраться за этот ход.', 'warn');
      return;
    }
    const draft = cloneBattle(battle);
    const before = { x: unit.x, y: unit.y };
    const result = moveUnit(draft, unit.id, path.path);
    const events: BattleFxEvent[] = [];
    if (result.steps > 0) {
      events.push({ id: ++eventSeq, type: 'move', from: before, to: { x, y } });
    }
    for (const effect of draft.effects) {
      events.push({ id: ++eventSeq, type: 'explosion', to: { x: effect.x, y: effect.y } });
    }
    set({ battle: draft, events: [...getState().events, ...events] });
  },

  fireAt: (targetId, mode) => {
    const battle = getState().battle;
    if (!battle || battle.phase !== 'player') return;
    const shooter = unitById(battle, battle.selectedId);
    const target = unitById(battle, targetId);
    if (!shooter || !target) return;
    const draft = cloneBattle(battle);
    const outcome = engineFire(draft, shooter.id, target.id, mode);
    if (!outcome.ok) {
      getState().pushToast(outcome.reason ?? 'Выстрел невозможен', 'warn');
      return;
    }
    const events: BattleFxEvent[] = [
      {
        id: ++eventSeq,
        type: 'shot',
        from: { x: shooter.x, y: shooter.y },
        to: { x: target.x, y: target.y },
        hit: outcome.hits > 0
      }
    ];
    set({ battle: draft, events: [...getState().events, ...events] });
  },

  throwGrenadeAt: (x, y) => {
    const battle = getState().battle;
    if (!battle || battle.phase !== 'player') return;
    const unit = unitById(battle, battle.selectedId);
    if (!unit) return;
    const draft = cloneBattle(battle);
    const outcome = throwGrenade(draft, unit.id, x, y);
    if (!outcome.ok) {
      getState().pushToast(outcome.reason ?? 'Бросок невозможен', 'warn');
      return;
    }
    set({
      battle: draft,
      events: [...getState().events, { id: ++eventSeq, type: 'explosion', to: { x, y } }]
    });
  },

  crouch: () => {
    const battle = getState().battle;
    if (!battle || !battle.selectedId) return;
    const draft = cloneBattle(battle);
    toggleCrouch(draft, battle.selectedId);
    set({ battle: draft });
  },

  reload: () => {
    const battle = getState().battle;
    if (!battle || !battle.selectedId) return;
    const draft = cloneBattle(battle);
    if (!reloadWeapon(draft, battle.selectedId)) {
      getState().pushToast('Перезарядка невозможна.', 'warn');
      return;
    }
    set({ battle: draft });
  },

  swapWeapon: (weaponId) => {
    const battle = getState().battle;
    if (!battle || !battle.selectedId) return;
    const draft = cloneBattle(battle);
    if (switchWeapon(draft, battle.selectedId, weaponId)) set({ battle: draft });
  },

  heal: () => {
    const battle = getState().battle;
    if (!battle || !battle.selectedId) return;
    const draft = cloneBattle(battle);
    if (!useMedkit(draft, battle.selectedId)) {
      getState().pushToast('Аптечка не применена.', 'warn');
      return;
    }
    set({ battle: draft });
  },

  endTurn: () => {
    const battle = getState().battle;
    if (!battle || battle.phase !== 'player') return;
    const draft = cloneBattle(battle);
    endPlayerTurn(draft);
    updateVision(draft);
    set({ battle: draft });
    getState().autosave();
    getState().beginAlienTurn();
  },

  beginAlienTurn: () => {
    const battle = getState().battle;
    if (!battle) return;
    const queue = battle.units.filter((u) => u.alive && u.faction === 'alien').map((u) => u.id);
    set({ alienQueue: queue });
    if (queue.length === 0) {
      getState().finishAlienTurn();
      return;
    }
    // Ход пришельцев идёт по таймеру, чтобы игрок видел каждое действие.
    const step = () => {
      const st = getState();
      if (!st.battle || st.battle.phase !== 'alien') return;
      if (st.alienQueue.length === 0) {
        st.finishAlienTurn();
        return;
      }
      st.actNextAlien();
      window.setTimeout(step, 430);
    };
    window.setTimeout(step, 420);
  },

  actNextAlien: () => {
    const battle = getState().battle;
    const queue = [...getState().alienQueue];
    if (!battle || queue.length === 0) {
      getState().finishAlienTurn();
      return;
    }
    const alienId = queue.shift()!;
    const draft = cloneBattle(battle);
    const before = unitById(draft, alienId);
    const from = before ? { x: before.x, y: before.y } : undefined;
    const result = alienAct(draft, alienId);
    const after = unitById(draft, alienId);
    const events: BattleFxEvent[] = [];
    if (result.moved.length && from && after) {
      events.push({ id: ++eventSeq, type: 'move', from, to: { x: after.x, y: after.y } });
    }
    for (const shot of result.shots) {
      const target = unitById(draft, shot.targetId);
      if (after && target) {
        events.push({
          id: ++eventSeq,
          type: 'shot',
          from: { x: after.x, y: after.y },
          to: { x: target.x, y: target.y },
          hit: shot.hit
        });
      }
    }
    if (result.psi && after) {
      events.push({ id: ++eventSeq, type: 'psi', from: { x: after.x, y: after.y } });
    }
    for (const effect of draft.effects) {
      events.push({ id: ++eventSeq, type: 'explosion', to: { x: effect.x, y: effect.y } });
    }
    set({ battle: draft, alienQueue: queue, events: [...getState().events, ...events] });
    if (draft.phase === 'victory' || draft.phase === 'defeat') {
      set({ alienQueue: [] });
    }
  },

  finishAlienTurn: () => {
    const battle = getState().battle;
    if (!battle) return;
    if (battle.phase === 'victory' || battle.phase === 'defeat') {
      set({ alienQueue: [] });
      return;
    }
    const draft = cloneBattle(battle);
    beginPlayerTurn(draft);
    set({ battle: draft, alienQueue: [] });
    getState().autosave();
  },

  finishBattle: () => {
    const battle = getState().battle;
    if (!battle) {
      set({ screen: 'geoscape', battle: null });
      return;
    }
    const geo = structuredClone(getState().geo);
    const victory = battle.phase === 'victory';
    applyBattleResult(geo, {
      missionName: battle.mission.name,
      victory,
      kills: battle.stats.kills,
      losses: battle.stats.losses,
      unitResults: battle.units
        .filter((u) => u.faction === 'xcom')
        .map((u) => ({ id: u.id, alive: u.alive, kills: u.kills }))
    });
    set({ geo, battle: null, screen: 'geoscape', events: [], alienQueue: [], panel: null });
    getState().pushToast(
      victory ? `Победа! ${battle.stats.kills} пришельцев уничтожено.` : 'Миссия провалена. База понесла потери.',
      victory ? 'good' : 'warn'
    );
    getState().autosave();
  },

  consumeEvents: () => set({ events: [] }),

  autosave: async () => {
    try {
      const { geo, battle } = getState();
      await idbSet(SAVE_KEY, JSON.parse(JSON.stringify({ geo, battle, savedAt: Date.now() })));
      set({ hasSave: true });
    } catch (error) {
      console.warn('Автосохранение недоступно', error);
    }
  },

  loadSave: async () => {
    try {
      const data = await get<{ geo: GeoState; battle: BattleState | null }>(SAVE_KEY);
      if (!data) return false;
      // Совместимость со старыми сохранениями: достраиваем рюкзаки.
      data.geo.soldiers?.forEach(ensureLoadout);
      set({
        geo: data.geo,
        battle: data.battle,
        screen: data.battle ? 'battle' : 'geoscape',
        panel: null,
        events: [],
        alienQueue: []
      });
      return true;
    } catch (error) {
      console.warn('Загрузка не удалась', error);
      return false;
    }
  },

  checkSave: async () => {
    try {
      const data = await get(SAVE_KEY);
      set({ hasSave: Boolean(data) });
    } catch {
      set({ hasSave: false });
    }
  }
}));

export async function clearSave(): Promise<void> {
  await idbDel(SAVE_KEY);
}

export function currentSoldier(state: { battle: BattleState | null }): Soldier | undefined {
  return undefined;
}
