import { findItem, getAlien, getWeapon } from './registry';
import { armorValue } from './loadout';
import { generateMap, MAP_SIZE } from './mapgen';
import { Rng, rollDamage } from './rng';
import { computeReachable, findPath, isPassable, tileMoveCost, type PathNode } from './pathfinding';
import { chebyshev, computeSquadVision, coverBonus, distance, hasLineOfSight } from './los';
import type { BattleState, BattleUnit, MissionConfig, Soldier, Tile } from './types';

export interface SoldierSeed extends Soldier {}

export interface FireOutcome {
  ok: boolean;
  chance: number;
  hits: number;
  damage: number;
  killed: boolean;
  reason?: string;
}

export interface AlienActionResult {
  moved: PathNode[];
  shots: { targetId: string; hit: boolean; chance: number }[];
  psi: boolean;
  panicked: boolean;
}

let fxCounter = 0;

export function cloneBattle(state: BattleState): BattleState {
  return structuredClone(state);
}

function pushLog(state: BattleState, text: string, type: BattleState['log'][number]['type'] = 'info') {
  state.log.push({ id: ++state.seq, text, type });
  if (state.log.length > 120) state.log.splice(0, state.log.length - 120);
}

export function unitById(state: BattleState, id: string | null): BattleUnit | undefined {
  if (!id) return undefined;
  return state.units.find((u) => u.id === id);
}

export function livingUnits(state: BattleState, faction?: 'xcom' | 'alien'): BattleUnit[] {
  return state.units.filter((u) => u.alive && (!faction || u.faction === faction));
}

/** Создание боя из конфигурации миссии и состава отряда. */
export function createBattle(
  mission: MissionConfig,
  soldiers: SoldierSeed[],
  opts: { autoEndTurn?: boolean } = {}
): BattleState {
  const { tiles, xcomSpawn, alienSpawn } = generateMap(mission);
  const occupied = new Set<string>();
  const units: BattleUnit[] = [];

  soldiers.forEach((s, i) => {
    const pos = xcomSpawn[i % xcomSpawn.length];
    const weapon = getWeapon(s.weaponId);
    // Снаряжение из рюкзака: гранаты, аптечки и запасные магазины.
    const inventory: BattleUnit['inventory'] = [{ weaponId: s.weaponId, ammo: weapon.ammoMax }];
    let spareAmmo = 0;
    for (const entry of s.items ?? []) {
      const def = findItem(entry.itemId);
      if (!def) continue;
      if (def.kind === 'utility') {
        const carried = getWeapon(entry.itemId);
        inventory.push({ weaponId: entry.itemId, ammo: (carried.ammoMax || 1) * entry.count });
      } else if (def.kind === 'ammo' && def.ammoFor === s.weaponId) {
        spareAmmo += (def.ammoCount ?? 0) * entry.count;
      }
    }
    const ammoReserve = 1 + Math.floor(spareAmmo / Math.max(1, weapon.ammoMax));
    units.push({
      id: s.id,
      name: s.name,
      faction: 'xcom',
      kind: 'soldier',
      x: pos.x,
      y: pos.y,
      hp: Math.max(1, s.hp),
      maxHp: s.maxHp,
      tu: s.tu,
      maxTu: s.tu,
      energy: 100,
      maxEnergy: 100,
      morale: 100,
      maxMorale: 100,
      accuracy: s.accuracy,
      reaction: s.reaction,
      strength: s.strength,
      stance: 'stand',
      weaponId: s.weaponId,
      ammo: weapon.ammoMax,
      inventory,
      ammoReserve,
      armor: s.armorId ? armorValue(s) : s.armor,
      alive: true,
      kills: 0,
      psi: 0,
      hasMoved: false,
      hasFired: false,
      turnStart: { x: pos.x, y: pos.y, tu: s.tu }
    });
    occupied.add(`${pos.x},${pos.y}`);
  });

  let alienIndex = 0;
  for (const group of mission.aliens) {
    const def = getAlien(group.kind);
    const weapon = getWeapon(def.weapon);
    for (let i = 0; i < group.count; i++) {
      let pos = alienSpawn[alienIndex % alienSpawn.length];
      let guard = 0;
      while (occupied.has(`${pos.x},${pos.y}`) && guard < alienSpawn.length) {
        alienIndex++;
        pos = alienSpawn[alienIndex % alienSpawn.length];
        guard++;
      }
      alienIndex++;
      occupied.add(`${pos.x},${pos.y}`);
      units.push({
        id: `alien-${group.kind}-${i + 1}`,
        name: `${def.name} ${i + 1}`,
        faction: 'alien',
        kind: def.id,
        x: pos.x,
        y: pos.y,
        hp: def.hp,
        maxHp: def.hp,
        tu: def.tu,
        maxTu: def.tu,
        energy: 100,
        maxEnergy: 100,
        morale: 100,
        maxMorale: 100,
        accuracy: def.accuracy,
        reaction: def.reaction,
        strength: 60,
        stance: 'stand',
        weaponId: def.weapon,
        ammo: weapon.ammoMax,
        inventory: [{ weaponId: def.weapon, ammo: weapon.ammoMax }],
        armor: def.armor,
        alive: true,
        kills: 0,
        psi: def.psi,
        hasMoved: false,
        hasFired: false,
        turnStart: { x: pos.x, y: pos.y, tu: def.tu }
      });
    }
  }

  const state: BattleState = {
    mission,
    width: MAP_SIZE.width,
    height: MAP_SIZE.height,
    tiles,
    units,
    selectedId: units.find((u) => u.faction === 'xcom')?.id ?? null,
    turn: 1,
    phase: 'player',
    log: [],
    effects: [],
    visible: Array.from({ length: MAP_SIZE.height }, () => Array(MAP_SIZE.width).fill(false)),
    explored: Array.from({ length: MAP_SIZE.height }, () => Array(MAP_SIZE.width).fill(false)),
    rngState: mission.seed,
    seq: 0,
    stats: { shots: 0, hits: 0, kills: 0, losses: 0, turns: 0 },
    autoEndTurn: opts.autoEndTurn ?? true
  };
  pushLog(state, `Миссия «${mission.name}». Отряд высадился.`, 'turn');
  updateVision(state);
  return state;
}

export function updateVision(state: BattleState) {
  const { visible, explored } = computeSquadVision(state);
  state.visible = visible;
  state.explored = explored;
}

export function selectUnit(state: BattleState, id: string) {
  const unit = unitById(state, id);
  if (unit && unit.alive && unit.faction === 'xcom') {
    state.selectedId = id;
    updateVision(state);
  }
}

export function toggleCrouch(state: BattleState, id: string): boolean {
  const unit = unitById(state, id);
  if (!unit || !unit.alive) return false;
  const cost = 4;
  if (unit.tu < cost) return false;
  unit.stance = unit.stance === 'stand' ? 'crouch' : 'stand';
  unit.tu -= cost;
  updateVision(state);
  pushLog(state, `${unit.name}: ${unit.stance === 'crouch' ? 'присел' : 'встал'}.`);
  return true;
}

export function reloadWeapon(state: BattleState, id: string): boolean {
  const unit = unitById(state, id);
  if (!unit || !unit.alive) return false;
  const weapon = getWeapon(unit.weaponId);
  if (unit.tu < weapon.reloadTu) return false;
  if (unit.ammo === weapon.ammoMax) return false;
  if ((unit.ammoReserve ?? 0) <= 0) {
    pushLog(state, `${unit.name}: закончились патроны к ${weapon.name}.`);
    return false;
  }
  unit.tu -= weapon.reloadTu;
  unit.ammo = weapon.ammoMax;
  unit.ammoReserve = (unit.ammoReserve ?? 0) - 1;
  pushLog(state, `${unit.name}: перезарядка ${weapon.name} (резерв: ${unit.ammoReserve}).`);
  return true;
}

export function switchWeapon(state: BattleState, id: string, weaponId: string): boolean {
  const unit = unitById(state, id);
  if (!unit || !unit.alive) return false;
  const item = unit.inventory.find((i) => i.weaponId === weaponId);
  if (!item) return false;
  if (getWeapon(weaponId).thrown) return false;
  if (unit.tu < 10) return false;
  unit.tu -= 10;
  unit.weaponId = weaponId;
  unit.ammo = item.ammo;
  pushLog(state, `${unit.name}: взял ${getWeapon(weaponId).name}.`);
  return true;
}

/** Точность выстрела с учётом дистанции, укрытия, стойки и режима. */
export function hitChance(
  state: BattleState,
  shooter: BattleUnit,
  target: BattleUnit,
  mode: 'snap' | 'aimed' | 'auto'
): number {
  const weapon = getWeapon(shooter.weaponId);
  const dist = distance(shooter.x, shooter.y, target.x, target.y);
  const distFactor = Math.max(0.35, Math.min(1.15, 1.25 - dist / (weapon.range * 1.7)));
  let acc = weapon.accuracy * (shooter.accuracy / 60) * distFactor;
  if (mode === 'aimed') acc *= 1.3;
  if (mode === 'auto') acc *= 0.65;
  if (shooter.stance === 'crouch') acc += 5;
  acc -= coverBonus(state, shooter, target);
  if (shooter.morale < 30) acc *= 0.75;
  return Math.max(5, Math.min(98, Math.round(acc)));
}

function applyDamage(state: BattleState, target: BattleUnit, raw: number, rng: Rng): { damage: number; killed: boolean } {
  const damage = Math.max(1, raw - target.armor);
  target.hp -= damage;
  if (target.hp <= 0) {
    target.hp = 0;
    target.alive = false;
    if (target.faction === 'alien') {
      state.stats.kills++;
      pushLog(state, `${target.name} уничтожен!`, 'kill');
      for (const ally of livingUnits(state, 'xcom')) {
        ally.morale = Math.min(ally.maxMorale, ally.morale + 8);
      }
    } else {
      state.stats.losses++;
      pushLog(state, `${target.name} погиб!`, 'kill');
      for (const ally of livingUnits(state, 'xcom')) {
        ally.morale = Math.max(0, ally.morale - 20);
      }
    }
    return { damage, killed: true };
  }
  pushLog(state, `${target.name}: -${damage} HP (${target.hp}/${target.maxHp})`, 'damage');
  if (target.faction === 'xcom') {
    target.morale = Math.max(0, target.morale - 8);
  }
  return { damage, killed: false };
}

/** Один выстрел (используется и игроком, и ИИ, и реакционным огнём). */
export function resolveShot(
  state: BattleState,
  shooter: BattleUnit,
  target: BattleUnit,
  mode: 'snap' | 'aimed' | 'auto',
  rng: Rng
): FireOutcome {
  const weapon = getWeapon(shooter.weaponId);
  const cost = mode === 'aimed' ? weapon.tuAimed : mode === 'auto' ? weapon.tuAuto : weapon.tuSnap;
  if (shooter.tu < cost) return { ok: false, chance: 0, hits: 0, damage: 0, killed: false, reason: 'Мало очков действий' };
  if (shooter.ammo <= 0) return { ok: false, chance: 0, hits: 0, damage: 0, killed: false, reason: 'Нет патронов' };
  if (!hasLineOfSight(state, shooter.x, shooter.y, target.x, target.y)) {
    return { ok: false, chance: 0, hits: 0, damage: 0, killed: false, reason: 'Нет линии видимости' };
  }
  if (distance(shooter.x, shooter.y, target.x, target.y) > weapon.range * 1.5) {
    return { ok: false, chance: 0, hits: 0, damage: 0, killed: false, reason: 'Вне дальности' };
  }
  const chance = hitChance(state, shooter, target, mode);
  const shots = mode === 'auto' ? Math.min(3, shooter.ammo) : 1;
  shooter.tu -= cost;
  shooter.hasFired = true;
  let hits = 0;
  let totalDamage = 0;
  let killed = false;
  for (let i = 0; i < shots; i++) {
    if (!target.alive) break;
    shooter.ammo--;
    state.stats.shots++;
    if (rng.chance(chance)) {
      hits++;
      state.stats.hits++;
      const result = applyDamage(state, target, rollDamage(weapon.damage, rng), rng);
      totalDamage += result.damage;
      killed = result.killed;
    } else {
      pushLog(state, `${shooter.name} промахнулся по ${target.name}.`, 'info');
    }
  }
  if (hits > 0) {
    pushLog(
      state,
      `${shooter.name} → ${target.name}: ${hits}/${shots} попаданий, ${totalDamage} урона (шанс ${chance}%).`,
      'damage'
    );
  }
  if (shooter.faction === 'alien') {
    state.effects.push({ id: ++state.seq, x: target.x, y: target.y, radius: 0.4, kind: 'plasma' });
  }
  checkOutcome(state);
  return { ok: true, chance, hits, damage: totalDamage, killed };
}

export function fire(
  state: BattleState,
  shooterId: string,
  targetId: string,
  mode: 'snap' | 'aimed' | 'auto',
  rng = new Rng(state.rngState)
): FireOutcome {
  const shooter = unitById(state, shooterId);
  const target = unitById(state, targetId);
  if (!shooter || !target || !shooter.alive || !target.alive) {
    return { ok: false, chance: 0, hits: 0, damage: 0, killed: false, reason: 'Недопустимая цель' };
  }
  if (shooter.faction === target.faction) {
    return { ok: false, chance: 0, hits: 0, damage: 0, killed: false, reason: 'Свой среди своих' };
  }
  const outcome = resolveShot(state, shooter, target, mode, rng);
  state.rngState = Math.floor(rng.float() * 1e9) + 1;
  if (outcome.ok) updateVision(state);
  return outcome;
}

/** Взрыв: урон по площади, разрушение объектов, огонь и дым. */
export function explode(state: BattleState, x: number, y: number, radius: number, power: number, rng: Rng) {
  state.effects.push({ id: ++state.seq, x, y, radius, kind: 'explosion' });
  pushLog(state, `Взрыв в клетке ${x}:${y}.`, 'warn');
  for (const unit of livingUnits(state)) {
    const dist = Math.hypot(unit.x - x, unit.y - y);
    if (dist <= radius + 0.5) {
      const falloff = 1 - dist / (radius + 1);
      applyDamage(state, unit, rollDamage(power * falloff, rng), rng);
    }
  }
  for (let ty = Math.floor(y - radius); ty <= Math.ceil(y + radius); ty++) {
    for (let tx = Math.floor(x - radius); tx <= Math.ceil(x + radius); tx++) {
      if (tx < 0 || ty < 0 || tx >= state.width || ty >= state.height) continue;
      if (Math.hypot(tx - x, ty - y) > radius) continue;
      const tile: Tile = state.tiles[ty][tx];
      if (tile.object !== 'none' && tile.hp > 0) {
        tile.hp -= power;
        if (tile.hp <= 0) {
          tile.object = 'none';
          tile.walkable = true;
          tile.opaque = false;
          tile.height = 0;
          tile.fire = rng.chance(35) ? 2 : 0;
          pushLog(state, `Разрушено укрытие в ${tx}:${ty}.`);
        }
      } else if (rng.chance(25)) {
        tile.fire = Math.max(tile.fire, 2);
      }
      if (rng.chance(30)) tile.smoke = Math.max(tile.smoke, 3);
    }
  }
  checkOutcome(state);
}

export function throwGrenade(
  state: BattleState,
  unitId: string,
  tx: number,
  ty: number,
  rng = new Rng(state.rngState)
): FireOutcome {
  const unit = unitById(state, unitId);
  if (!unit || !unit.alive) return { ok: false, chance: 0, hits: 0, damage: 0, killed: false, reason: 'Нет бойца' };
  const item = unit.inventory.find((i) => getWeapon(i.weaponId).thrown && i.ammo > 0);
  if (!item) return { ok: false, chance: 0, hits: 0, damage: 0, killed: false, reason: 'Нет гранат' };
  const weapon = getWeapon(item.weaponId);
  if (unit.tu < weapon.tuSnap) {
    return { ok: false, chance: 0, hits: 0, damage: 0, killed: false, reason: 'Мало очков действий' };
  }
  if (distance(unit.x, unit.y, tx, ty) > weapon.range) {
    return { ok: false, chance: 0, hits: 0, damage: 0, killed: false, reason: 'Слишком далеко' };
  }
  unit.tu -= weapon.tuSnap;
  item.ammo--;
  pushLog(state, `${unit.name} бросил гранату в ${tx}:${ty}.`);
  const before = state.stats.kills;
  explode(state, tx, ty, weapon.blastRadius ?? 2, weapon.damage, rng);
  state.rngState = Math.floor(rng.float() * 1e9) + 1;
  updateVision(state);
  return { ok: true, chance: 100, hits: 1, damage: weapon.damage, killed: state.stats.kills > before };
}

export function useMedkit(state: BattleState, unitId: string, targetId = unitId): boolean {
  const unit = unitById(state, unitId);
  const target = unitById(state, targetId);
  if (!unit || !target || !unit.alive || !target.alive) return false;
  const item = unit.inventory.find((i) => i.weaponId === 'medkit' && i.ammo > 0);
  if (!item) return false;
  const weapon = getWeapon('medkit');
  if (unit.tu < weapon.tuSnap) return false;
  if (chebyshev(unit.x, unit.y, target.x, target.y) > 1) return false;
  if (target.hp >= target.maxHp) return false;
  unit.tu -= weapon.tuSnap;
  item.ammo--;
  target.hp = Math.min(target.maxHp, target.hp + (weapon.heal ?? 20));
  pushLog(state, `${unit.name} подлечил ${target.name} (+${weapon.heal ?? 20} HP).`, 'info');
  return true;
}

/** Реакционный огонь: срабатывает при движении в зоне видимости противника. */
function reactionFire(state: BattleState, mover: BattleUnit, rng: Rng, used: Map<string, number>) {
  if (!mover.alive) return;
  for (const enemy of livingUnits(state, mover.faction === 'xcom' ? 'alien' : 'xcom')) {
    const weapon = getWeapon(enemy.weaponId);
    const shots = used.get(enemy.id) ?? 0;
    if (shots >= 2) continue;
    if (enemy.tu < weapon.tuSnap) continue;
    if (distance(enemy.x, enemy.y, mover.x, mover.y) > weapon.range) continue;
    if (!hasLineOfSight(state, enemy.x, enemy.y, mover.x, mover.y)) continue;
    // Стабильная формула реакции: шанс не «дёргается» на каждом шаге пути.
    const chance = Math.max(8, Math.min(70, enemy.reaction * 0.8 - (mover.stance === 'crouch' ? 10 : 0)));
    if (!rng.chance(chance)) continue;
    used.set(enemy.id, shots + 1);
    pushLog(state, `Реакционный огонь: ${enemy.name} по ${mover.name}.`, 'warn');
    resolveShot(state, enemy, mover, 'snap', rng);
    if (!mover.alive) break;
  }
}

export interface MoveResult {
  ok: boolean;
  steps: number;
  spent: number;
  reactionShots: number;
  reason?: string;
}

export function moveUnit(
  state: BattleState,
  unitId: string,
  path: PathNode[],
  rng = new Rng(state.rngState)
): MoveResult {
  const unit = unitById(state, unitId);
  if (!unit || !unit.alive) return { ok: false, steps: 0, spent: 0, reactionShots: 0, reason: 'Нет бойца' };
  if (state.phase !== 'player') {
    return { ok: false, steps: 0, spent: 0, reactionShots: 0, reason: 'Сейчас ход пришельцев' };
  }
  let spent = 0;
  let steps = 0;
  const used = new Map<string, number>();
  let reactionShots = 0;
  for (const node of path) {
    if (!unit.alive) break;
    if (node.x < 0 || node.y < 0 || node.x >= state.width || node.y >= state.height) break;
    if (!isPassable(state, node.x, node.y, unit.id)) break;
    const diagonal = node.x !== unit.x && node.y !== unit.y;
    let cost = tileMoveCost(state.tiles[node.y][node.x], diagonal);
    if (unit.energy <= 0) cost = Math.ceil(cost * 1.5);
    if (unit.tu < cost) break;
    unit.x = node.x;
    unit.y = node.y;
    unit.tu -= cost;
    unit.energy = Math.max(0, unit.energy - 2);
    unit.hasMoved = true;
    spent += cost;
    steps++;
    const before = state.stats.shots;
    reactionFire(state, unit, rng, used);
    if (state.stats.shots > before) reactionShots++;
    if (!unit.alive) break;
  }
  state.rngState = Math.floor(rng.float() * 1e9) + 1;
  updateVision(state);
  if (steps > 0) pushLog(state, `${unit.name} переместился на ${steps} кл. (-${spent} TU).`);
  checkOutcome(state);
  return { ok: steps > 0, steps, spent, reactionShots, reason: steps === 0 ? 'Путь заблокирован' : undefined };
}

export function checkOutcome(state: BattleState): void {
  if (state.phase === 'victory' || state.phase === 'defeat') return;
  const aliens = livingUnits(state, 'alien');
  const xcom = livingUnits(state, 'xcom');
  if (aliens.length === 0) {
    state.phase = 'victory';
    pushLog(state, 'Все пришельцы уничтожены. Победа!', 'turn');
  } else if (xcom.length === 0) {
    state.phase = 'defeat';
    pushLog(state, 'Отряд погиб. Поражение.', 'turn');
  }
}

function tickTiles(state: BattleState, rng: Rng) {
  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width; x++) {
      const tile = state.tiles[y][x];
      if (tile.fire > 0) {
        const victim = state.units.find((u) => u.alive && u.x === x && u.y === y);
        if (victim && rng.chance(50)) {
          applyDamage(state, victim, rng.int(5, 15), rng);
        }
        if (rng.chance(30)) {
          const nx = x + rng.int(-1, 1);
          const ny = y + rng.int(-1, 1);
          if (nx >= 0 && ny >= 0 && nx < state.width && ny < state.height && state.tiles[ny][nx].fire === 0) {
            state.tiles[ny][nx].fire = 1;
          }
        }
        tile.fire--;
      }
      if (tile.smoke > 0) tile.smoke--;
    }
  }
}

export function beginPlayerTurn(state: BattleState, rng = new Rng(state.rngState)) {
  state.phase = 'player';
  state.turn++;
  state.stats.turns = state.turn;
  tickTiles(state, rng);
  for (const unit of livingUnits(state, 'xcom')) {
    unit.tu = unit.maxTu;
    unit.energy = Math.min(unit.maxEnergy, unit.energy + 20);
    unit.morale = Math.min(unit.maxMorale, unit.morale + 5);
    unit.hasMoved = false;
    unit.hasFired = false;
    unit.turnStart = { x: unit.x, y: unit.y, tu: unit.tu };
    if (unit.morale <= 0) {
      unit.morale = 30;
      unit.tu = 0;
      pushLog(state, `${unit.name} в панике и не может действовать!`, 'warn');
    }
  }
  for (const alien of livingUnits(state, 'alien')) {
    alien.tu = alien.maxTu;
    alien.hasMoved = false;
    alien.hasFired = false;
    alien.turnStart = { x: alien.x, y: alien.y, tu: alien.tu };
  }
  state.selectedId = livingUnits(state, 'xcom').find((u) => u.tu > 0)?.id ?? null;
  pushLog(state, `=== Ход ${state.turn}. Ваш ход ===`, 'turn');
  updateVision(state);
  state.rngState = Math.floor(rng.float() * 1e9) + 1;
  if (state.turn > state.mission.turnLimit) {
    state.phase = 'defeat';
    pushLog(state, 'Время миссии истекло. Поражение.', 'turn');
  }
  checkOutcome(state);
}

export function endPlayerTurn(state: BattleState) {
  state.phase = 'alien';
  pushLog(state, '=== Ход пришельцев ===', 'turn');
}

/** Ход одного пришельца: пси-атака, стрельба или сближение. */
export function alienAct(
  state: BattleState,
  alienId: string,
  rng = new Rng(state.rngState)
): AlienActionResult {
  const alien = unitById(state, alienId);
  const result: AlienActionResult = { moved: [], shots: [], psi: false, panicked: false };
  if (!alien || !alien.alive || alien.faction !== 'alien' || state.phase !== 'alien') return result;
  const def = getAlien(alien.kind);
  const weapon = getWeapon(alien.weaponId);
  const targets = livingUnits(state, 'xcom');
  if (targets.length === 0) return result;

  const visible = targets
    .filter((t) => distance(alien.x, alien.y, t.x, t.y) <= 12 && hasLineOfSight(state, alien.x, alien.y, t.x, t.y))
    .sort((a, b) => a.hp - b.hp);
  const target = visible[0];

  if (!target) {
    // Сближение честным поиском пути — без «телепортов», как в багованной оригинальной версии.
    const nearest = [...targets].sort(
      (a, b) => distance(alien.x, alien.y, a.x, a.y) - distance(alien.x, alien.y, b.x, b.y)
    )[0];
    const budget = Math.min(alien.tu, 24);
    const pathResult = findPath(state, { x: alien.x, y: alien.y }, { x: nearest.x, y: nearest.y }, budget);
    if (pathResult && pathResult.path.length) {
      const used = new Map<string, number>();
      for (const node of pathResult.path) {
        const diagonal = node.x !== alien.x && node.y !== alien.y;
        const cost = tileMoveCost(state.tiles[node.y][node.x], diagonal);
        if (alien.tu < cost) break;
        alien.x = node.x;
        alien.y = node.y;
        alien.tu -= cost;
        result.moved.push({ x: node.x, y: node.y });
        reactionFire(state, alien, rng, used);
        if (!alien.alive) break;
      }
    }
    if (result.moved.length) {
      pushLog(state, `${alien.name} выдвигается вперёд.`, 'info');
    }
    state.rngState = Math.floor(rng.float() * 1e9) + 1;
    updateVision(state);
    checkOutcome(state);
    return result;
  }

  // Пси-атака Сектоидов
  if (def.psiAttack && alien.tu >= 20 && rng.chance(Math.min(30, def.psi / 3))) {
    alien.tu -= 20;
    const psiDamage = rng.int(10, 30);
    target.morale = Math.max(0, target.morale - psiDamage);
    result.psi = true;
    pushLog(state, `${alien.name} атакует разум ${target.name}: -${psiDamage} морали.`, 'warn');
    if (target.morale <= 0) {
      target.tu = 0;
      target.morale = 25;
      result.panicked = true;
      pushLog(state, `${target.name} в панике!`, 'warn');
    }
  } else if (alien.tu >= weapon.tuAimed && rng.chance(60)) {
    const out = resolveShot(state, alien, target, 'aimed', rng);
    result.shots.push({ targetId: target.id, hit: out.hits > 0, chance: out.chance });
  } else if (alien.tu >= weapon.tuSnap) {
    const out = resolveShot(state, alien, target, 'snap', rng);
    result.shots.push({ targetId: target.id, hit: out.hits > 0, chance: out.chance });
  } else {
    // Нет TU на выстрел — меняет стойку, чтобы не стоять мишенью.
    alien.stance = alien.stance === 'stand' ? 'crouch' : 'stand';
  }
  state.rngState = Math.floor(rng.float() * 1e9) + 1;
  updateVision(state);
  checkOutcome(state);
  return result;
}

export function clearEffects(state: BattleState) {
  state.effects = [];
}

export function computeReachableForSelected(state: BattleState): Map<number, number> {
  const unit = unitById(state, state.selectedId);
  if (!unit) return new Map();
  return computeReachable(state, unit);
}

export function newEffectId(): string {
  return `fx-${++fxCounter}`;
}
