import type { ReactNode } from 'react';
import { useGame } from '../store/gameStore';
import { ALIENS, CRAFT, MODS, RESEARCH, WEAPONS, getItem, getWeapon } from '../game/registry';
import {
  armorValue,
  availableItems,
  loadoutWeight,
  soldierArmorId,
  soldierCapacity,
  soldierItems
} from '../game/loadout';
import { availableResearch, formatGameDate, formatMoney } from '../game/geoscape';
import { KeyValue, Modal, RetroButton, SectionTitle, StatBar, WeaponSilhouette } from './common';

function PanelShell({
  title,
  children,
  wide,
  testId,
  footer
}: {
  title: string;
  children: ReactNode;
  wide?: boolean;
  testId?: string;
  footer?: React.ReactNode;
}) {
  const setPanel = useGame((s) => s.setPanel);
  return (
    <Modal title={title} onClose={() => setPanel(null)} wide={wide} testId={testId} footer={footer}>
      {children}
    </Modal>
  );
}

export function BasePanel() {
  const geo = useGame((s) => s.geo);
  const setPanel = useGame((s) => s.setPanel);
  const launch = useGame((s) => s.launchInterception);
  const startMission = useGame((s) => s.startTrainingMission);
  const base = geo.base;
  const facilities: Array<[string, number, string]> = [
    ['Ангары', base.hangars, 'Размещение перехватчиков и транспорта'],
    ['Казармы', base.barracks, 'Проживание и тренировка бойцов'],
    ['Лаборатории', base.labs, 'Научные исследования'],
    ['Мастерские', base.workshops, 'Производство снаряжения'],
    ['Радар', base.radar, 'Обнаружение НЛО'],
    ['Содержание пришельцев', base.alienContainment, 'Пленники для допросов']
  ];
  const crashed = geo.contacts.filter((c) => c.shotDown);

  return (
    <PanelShell title={`База: ${base.name}`} wide testId="panel-base">
      <div className="grid gap-3 md:grid-cols-2">
        <div>
          <SectionTitle>Инфраструктура</SectionTitle>
          <div className="space-y-1">
            {facilities.map(([name, level, desc]) => (
              <div key={name} className="hud-panel-flat px-2 py-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11.5px] text-ufo-text">{name}</span>
                  <span className="text-[11px] text-ufo-accent">
                    {'▮'.repeat(Math.max(1, level))} {level > 0 ? `ур. ${level}` : 'нет'}
                  </span>
                </div>
                <div className="text-[9.5px] text-ufo-dim">{desc}</div>
              </div>
            ))}
          </div>
        </div>
        <div>
          <SectionTitle>Ресурсы</SectionTitle>
          <KeyValue k="Фонд" v={formatMoney(geo.funds)} accent />
          <KeyValue k="Учёные" v={`${geo.scientists} чел.`} />
          <KeyValue k="Инженеры" v={`${geo.engineers} чел.`} />
          <KeyValue k="Дата" v={formatGameDate(geo.time)} />
          <KeyValue k="Очки X-COM" v={geo.score} accent />

          <SectionTitle>Флот</SectionTitle>
          {geo.availableCraft.map((id) => {
            const craft = CRAFT.find((c) => c.id === id);
            if (!craft) return null;
            return (
              <div key={id} className="hud-panel-flat mb-1 flex items-center justify-between px-2 py-1">
                <div>
                  <div className="text-[11px] text-ufo-text">{craft.name}</div>
                  <div className="text-[9px] text-ufo-dim">
                    скорость {craft.maxSpeed} · урон {craft.damage} · корпус {craft.hull}
                  </div>
                </div>
                <RetroButton
                  className="!px-2 !py-1 !text-[9px]"
                  disabled={geo.contacts.filter((c) => c.detected && !c.shotDown).length === 0}
                  onClick={() => {
                    const target = geo.contacts.find((c) => c.detected && !c.shotDown);
                    if (target) {
                      setPanel(null);
                      launch(target.id, craft.id);
                    }
                  }}
                >
                  Вылет
                </RetroButton>
              </div>
            );
          })}

          <SectionTitle>Операции</SectionTitle>
          <div className="flex flex-wrap gap-1">
            <RetroButton onClick={() => { setPanel(null); startMission(); }}>▶ Вылет на задание</RetroButton>
            <RetroButton
              disabled={crashed.length === 0}
              onClick={() => {
                if (crashed[0]) {
                  setPanel(null);
                  useGame.getState().startUfoMission(crashed[0].id);
                }
              }}
            >
              ☠ Обломки НЛО ({crashed.length})
            </RetroButton>
          </div>
        </div>
      </div>
    </PanelShell>
  );
}

export function ResearchPanel() {
  const geo = useGame((s) => s.geo);
  const doResearch = useGame((s) => s.doResearch);
  const available = availableResearch(geo);
  const categories = ['Пришельцы', 'Технологии', 'Оружие', 'Корабли'] as const;

  return (
    <PanelShell title="Дерево исследований" wide testId="panel-research">
      <div className="mb-2 flex flex-wrap gap-2 text-[10px] text-ufo-dim">
        <span>
          Завершено: <b className="text-ufo-accent">{geo.completedResearch.length}</b>/{RESEARCH.length}
        </span>
        <span>
          Учёные: <b className="text-ufo-text">{geo.scientists}</b>
        </span>
        <span>
          Фонд: <b className="text-ufo-accent">{formatMoney(geo.funds)}</b>
        </span>
      </div>
      <div className="grid gap-2 md:grid-cols-2">
        {categories.map((category) => (
          <div key={category}>
            <SectionTitle>{category}</SectionTitle>
            {RESEARCH.filter((r) => r.category === category).map((r) => {
              const done = geo.completedResearch.includes(r.id);
              const active = geo.research.find((p) => p.id === r.id && p.active);
              const locked = r.requires.some((req) => !geo.completedResearch.includes(req));
              const canStart = available.some((a) => a.id === r.id) && geo.funds >= r.cost;
              return (
                <div
                  key={r.id}
                  className={`hud-panel-flat mb-1 px-2 py-1.5 ${
                    done ? 'opacity-70' : locked ? 'opacity-55' : ''
                  }`}
                  data-testid={`research-${r.id}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11.5px] text-ufo-text">{r.name}</span>
                        {done && <span className="text-[8.5px] uppercase text-ufo-accent">готово</span>}
                        {active && <span className="text-[8.5px] uppercase text-ufo-accent2">в работе</span>}
                        {locked && <span className="text-[8.5px] uppercase text-ufo-danger">закрыто</span>}
                      </div>
                      <div className="mt-0.5 text-[9.5px] leading-snug text-ufo-dim">{r.description}</div>
                      <div className="mt-0.5 text-[8.5px] text-ufo-dim/80">
                        {r.days} дн. · {formatMoney(r.cost)}
                        {r.requires.length > 0 && ` · требует: ${r.requires.map((q) => RESEARCH.find((x) => x.id === q)?.name ?? q).join(', ')}`}
                      </div>
                    </div>
                    {!done && !active && (
                      <RetroButton
                        className="!px-2 !py-1 !text-[8.5px]"
                        disabled={!canStart}
                        onClick={() => doResearch(r.id)}
                        testId={`start-research-${r.id}`}
                      >
                        Начать
                      </RetroButton>
                    )}
                  </div>
                  {active && (
                    <div className="mt-1">
                      <StatBar
                        value={Math.max(0, 100 - (active.daysLeft / r.days) * 100)}
                        max={100}
                        color="#49b6ff"
                        label={`осталось ${active.daysLeft.toFixed(1)} дн.`}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </PanelShell>
  );
}

export function SoldiersPanel() {
  const geo = useGame((s) => s.geo);
  const hire = useGame((s) => s.hire);
  const setWeapon = useGame((s) => s.setSoldierWeapon);
  const openLoadout = useGame((s) => s.openLoadout);
  return (
    <PanelShell
      title="Личный состав"
      wide
      testId="panel-soldiers"
      footer={
        <div className="flex items-center justify-between text-[10px] text-ufo-dim">
          <span>Найм бойца: $40 000 · свободный фонд: {formatMoney(geo.funds)}</span>
          <RetroButton onClick={hire} testId="hire-soldier">
            + Нанять бойца
          </RetroButton>
        </div>
      }
    >
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-[10.5px]">
          <thead>
            <tr className="border-b border-ufo-line/60 text-left text-[9px] uppercase tracking-wider text-ufo-dim">
              <th className="py-1">Имя</th>
              <th>Звание</th>
              <th>HP</th>
              <th>TU</th>
              <th>Меткость</th>
              <th>Реакция</th>
              <th>Выносл.</th>
              <th>Миссии</th>
              <th>Убийства</th>
              <th>Оружие</th>
              <th>Рюкзак</th>
              <th>Статус</th>
            </tr>
          </thead>
          <tbody>
            {geo.soldiers.map((s) => (
              <tr key={s.id} className="border-b border-ufo-line2/40" data-testid={`soldier-${s.id}`}>
                <td className="py-1 text-ufo-text">{s.name}</td>
                <td className="text-ufo-dim">{s.rank}</td>
                <td>{s.maxHp}</td>
                <td>{s.tu}</td>
                <td>{s.accuracy}</td>
                <td>{s.reaction}</td>
                <td>{s.strength}</td>
                <td>{s.missions}</td>
                <td className="text-ufo-accent">{s.kills}</td>
                <td>
                  <select
                    className="hud-input !px-1 !py-0.5 !text-[9.5px]"
                    value={s.weaponId}
                    data-testid={`weapon-select-${s.id}`}
                    onChange={(e) => setWeapon(s.id, e.target.value)}
                  >
                    {geo.unlockedWeapons.map((id) => (
                      <option key={id} value={id}>
                        {getWeapon(id).name}
                      </option>
                    ))}
                  </select>
                </td>
                <td>
                  <RetroButton
                    className="!px-1.5 !py-0.5 !text-[8.5px]"
                    onClick={() => openLoadout(s.id)}
                    testId={`open-loadout-${s.id}`}
                  >
                    Рюкзак
                  </RetroButton>
                </td>
                <td className={s.status === 'wounded' ? 'text-ufo-warn' : 'text-ufo-accent'}>
                  {s.status === 'ok' ? 'готов' : s.status === 'wounded' ? 'ранен' : 'погиб'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-2 text-[9.5px] text-ufo-dim">
        Бойцы получают звания за убийства: каждые 2 победы — новое звание, +2 HP, +2 меткости, +2 реакции.
        Новое оружие появляется в списке после соответствующих исследований.
      </div>
    </PanelShell>
  );
}

export function UfopediaPanel() {
  const selected = useGame((s) => s.selectedDossier);
  const setDossier = useGame((s) => s.setDossier);
  const alien = ALIENS.find((a) => a.id === selected) ?? ALIENS[0];
  const weapon = getWeapon(alien.weapon);

  return (
    <PanelShell title="Уфопедия · досье пришельцев" wide testId="panel-ufopedia">
      <div className="grid gap-3 md:grid-cols-[200px_1fr]">
        <div className="space-y-1">
          <SectionTitle>Записи</SectionTitle>
          {ALIENS.map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={() => setDossier(a.id)}
              className={`btn-retro w-full !justify-start !px-2 !py-1.5 !text-[10.5px] ${
                a.id === alien.id ? '!border-ufo-accent !text-ufo-accent' : ''
              }`}
              data-testid={`dossier-${a.id}`}
            >
              ◈ {a.name}
            </button>
          ))}
          <div className="mt-2 text-[9px] leading-snug text-ufo-dim">
            Досье пополняется вскрытиями и допросами пленников.
          </div>
        </div>
        <div>
          <div className="mb-1 flex items-center gap-2">
            <span className="text-[16px] text-ufo-accent" data-testid="dossier-name">
              {alien.name}
            </span>
            <span className="rounded bg-ufo-danger/15 px-1.5 py-[1px] text-[8.5px] uppercase tracking-wider text-ufo-danger">
              пришелец
            </span>
            {alien.psiAttack && (
              <span className="rounded bg-ufo-accent2/15 px-1.5 py-[1px] text-[8.5px] uppercase tracking-wider text-ufo-accent2">
                псионика
              </span>
            )}
          </div>
          <p className="text-[11px] leading-relaxed text-ufo-text/90" data-testid="dossier-text">
            {alien.ufopedia}
          </p>
          <div className="mt-2 grid grid-cols-2 gap-x-3">
            <div>
              <KeyValue k="Здоровье" v={alien.hp} />
              <KeyValue k="Очки действий" v={alien.tu} />
              <KeyValue k="Меткость" v={alien.accuracy} />
            </div>
            <div>
              <KeyValue k="Реакция" v={alien.reaction} />
              <KeyValue k="Броня" v={alien.armor} />
              <KeyValue k="Пси" v={alien.psi} />
            </div>
          </div>
          <SectionTitle>Вооружение</SectionTitle>
          <div className="flex items-center gap-2">
            <WeaponSilhouette sprite={weapon.sprite} size={64} />
            <div>
              <div className="text-[11px] text-ufo-text">{weapon.name}</div>
              <div className="text-[9.5px] text-ufo-dim">
                урон {weapon.damage} · точность {weapon.accuracy}% · патроны {weapon.ammoMax}
              </div>
            </div>
          </div>
        </div>
      </div>
    </PanelShell>
  );
}

export function AvengerPanel() {
  const geo = useGame((s) => s.geo);
  const avenger = CRAFT.find((c) => c.id === 'avenger')!;
  const interceptor = CRAFT.find((c) => c.id === 'interceptor')!;
  const unlocked = geo.availableCraft.includes('avenger');
  return (
    <PanelShell title="Корабль «Мститель» / Avenger" wide testId="panel-avenger">
      <div className="grid gap-3 md:grid-cols-[1fr_240px]">
        <div>
          <div className="mb-1 flex items-center gap-2">
            <span className="text-[16px] text-ufo-accent">Мститель</span>
            <span className="text-[10px] uppercase tracking-widest text-ufo-dim">Avenger</span>
            <span
              className={`rounded px-1.5 py-[1px] text-[8.5px] uppercase ${
                unlocked ? 'bg-ufo-accent/15 text-ufo-accent' : 'bg-ufo-danger/15 text-ufo-danger'
              }`}
            >
              {unlocked ? 'доступен' : 'требует исследований'}
            </span>
          </div>
          <p className="text-[11px] leading-relaxed text-ufo-text/90">{avenger.description}</p>
          <div className="mt-2 grid grid-cols-2 gap-x-4">
            <div>
              <KeyValue k="Макс. скорость" v={avenger.maxSpeed} accent />
              <KeyValue k="Ускорение" v={avenger.acceleration} accent />
              <KeyValue k="Топливо" v={avenger.fuel} accent />
              <KeyValue k="Оружейные отсеки" v={avenger.weaponPods} accent />
            </div>
            <div>
              <KeyValue k="Урон" v={avenger.damage} accent />
              <KeyValue k="Грузовой отсек" v={avenger.cargo} accent />
              <KeyValue k="Отсек БПЛА" v={avenger.droneBay} accent />
              <KeyValue k="Корпус" v={avenger.hull} accent />
            </div>
          </div>
          <SectionTitle>Путь к Мстителю</SectionTitle>
          <div className="text-[10px] leading-relaxed text-ufo-dim">
            1. Исследовать «Сплав пришельцев» → 2. «Навигация НЛО» → 3. «Мститель (Avenger)». После завершения
            корабль появится в ангарах.
          </div>
        </div>
        <div>
          <SectionTitle>Сравнение</SectionTitle>
          <div className="hud-panel-flat px-2 py-1.5 text-[10px]">
            <div className="mb-1 text-ufo-dim">Перехватчик</div>
            <KeyValue k="Скорость" v={interceptor.maxSpeed} />
            <KeyValue k="Урон" v={interceptor.damage} />
            <KeyValue k="Корпус" v={interceptor.hull} />
            <div className="mt-2 mb-1 text-ufo-accent">Мститель</div>
            <KeyValue k="Скорость" v={avenger.maxSpeed} accent />
            <KeyValue k="Урон" v={avenger.damage} accent />
            <KeyValue k="Корпус" v={avenger.hull} accent />
          </div>
        </div>
      </div>
    </PanelShell>
  );
}

export function InventoryPanel() {
  const battle = useGame((s) => s.battle);
  const swap = useGame((s) => s.swapWeapon);
  const setPanel = useGame((s) => s.setPanel);
  const unit = battle?.units.find((u) => u.id === battle.selectedId);
  if (!battle || !unit) {
    return (
      <PanelShell title="Инвентарь">
        <div className="text-[11px] text-ufo-dim">Боец не выбран.</div>
      </PanelShell>
    );
  }
  return (
    <PanelShell title={`Инвентарь · ${unit.name}`} testId="panel-inventory">
      <div className="grid gap-2 sm:grid-cols-2">
        <div>
          <SectionTitle>Снаряжение</SectionTitle>
          {unit.inventory.map((item) => {
            const w = getWeapon(item.weaponId);
            return (
              <div key={item.weaponId} className="hud-panel-flat mb-1 flex items-center gap-2 px-2 py-1.5">
                <WeaponSilhouette sprite={w.sprite} size={44} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[11px] text-ufo-text">{w.name}</div>
                  <div className="text-[9px] text-ufo-dim">
                    {w.class} · урон {w.damage} · {item.ammo}/{w.ammoMax}
                  </div>
                </div>
                <RetroButton
                  className="!px-2 !py-1 !text-[8.5px]"
                  active={unit.weaponId === item.weaponId}
                  onClick={() => swap(item.weaponId)}
                >
                  {unit.weaponId === item.weaponId ? 'в руках' : 'взять'}
                </RetroButton>
              </div>
            );
          })}
        </div>
        <div>
          <SectionTitle>Характеристики оружия</SectionTitle>
          {unit.inventory.map((item) => {
            const w = getWeapon(item.weaponId);
            return (
              <div key={item.weaponId} className="mb-2">
                <div className="text-[10px] text-ufo-accent">{w.name}</div>
                <div className="text-[9px] leading-snug text-ufo-dim">{w.description}</div>
                <div className="mt-0.5 flex flex-wrap gap-x-3 text-[9px] text-ufo-dim">
                  <span>Навскидку: {w.tuSnap} TU</span>
                  <span>Прицельно: {w.tuAimed} TU</span>
                  {w.tuAuto > 0 && <span>Очередь: {w.tuAuto} TU</span>}
                </div>
              </div>
            );
          })}
          <RetroButton onClick={() => setPanel(null)} className="mt-1">
            Закрыть
          </RetroButton>
        </div>
      </div>
    </PanelShell>
  );
}

export function LogPanel() {
  const battle = useGame((s) => s.battle);
  return (
    <PanelShell title="Журнал боя" wide testId="panel-log">
      <div className="space-y-[2px] font-mono text-[10.5px]">
        {(battle?.log ?? []).slice().reverse().map((entry) => (
          <div
            key={entry.id}
            className={
              entry.type === 'kill'
                ? 'text-ufo-danger'
                : entry.type === 'damage'
                  ? 'text-ufo-warn'
                  : entry.type === 'turn'
                    ? 'mt-1 text-ufo-accent'
                    : entry.type === 'warn'
                      ? 'text-ufo-accent2'
                      : 'text-ufo-dim'
            }
          >
            {entry.text}
          </div>
        ))}
        {(!battle || battle.log.length === 0) && <div className="text-ufo-dim">Записей нет.</div>}
      </div>
    </PanelShell>
  );
}

export function ModsPanel() {
  return (
    <PanelShell title="Моды (JSON)" wide testId="panel-mods">
      <div className="space-y-2">
        {MODS.map((m) => (
          <div key={m.id} className="hud-panel-flat px-2 py-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[12px] text-ufo-accent">{m.name}</span>
              <span className="text-[9px] text-ufo-dim">v{m.version} · id: {m.id}</span>
            </div>
            <div className="text-[10px] text-ufo-dim">{m.description}</div>
            <div className="mt-1 flex flex-wrap gap-x-3 text-[9px] text-ufo-dim">
              <span>Оружие: {(m.weapons ?? []).map((w) => w.name).join(', ') || '—'}</span>
              <span>Пришельцы: {(m.aliens ?? []).map((a) => a.name).join(', ') || '—'}</span>
            </div>
          </div>
        ))}
        <SectionTitle>Как добавить мод</SectionTitle>
        <pre className="hud-panel-flat overflow-x-auto px-2 py-1.5 text-[9.5px] text-ufo-dim">{`// src/data/mods/my-mod.json
{
  "id": "my-mod",
  "name": "Мой мод",
  "version": "1.0.0",
  "weapons": [ { "id": "laser_pistol", "name": "Лазерный пистолет", ... } ],
  "aliens":  [ { "id": "ethereal", "name": "Эфириал", ... } ]
}`}</pre>
        <div className="text-[9.5px] text-ufo-dim">
          Файлы модов объединяются с базой в <code>src/game/registry.ts</code>. Всего оружия: {WEAPONS.length}.
        </div>
      </div>
    </PanelShell>
  );
}

export function HelpPanel() {
  const setPanel = useGame((s) => s.setPanel);
  const screen = useGame((s) => s.screen);
  return (
    <PanelShell title="Управление и подсказки" wide testId="panel-help">
      <div className="grid gap-3 md:grid-cols-2">
        <div>
          <SectionTitle>Геоскейп</SectionTitle>
          <ul className="space-y-1 text-[10.5px] text-ufo-text/90">
            <li>• Перетаскивание глобуса — вращение планеты.</li>
            <li>• Тап по красному маркеру — выбор цели, затем «Перехват».</li>
            <li>• Кнопки скорости: пауза, 1×, 5×, 30×, 60× (минут в секунду).</li>
            <li>• «Вылет на задание» — учебная миссия 4 бойца против 3 Сектоидов.</li>
            <li>• Автосохранение — в конце каждого хода и после боя.</li>
          </ul>
          <SectionTitle>Бой</SectionTitle>
          <ul className="space-y-1 text-[10.5px] text-ufo-text/90">
            <li>• Один палец — панорама, два пальца — пинч-зум.</li>
            <li>• Тап по бойцу — выбор. Тап по клетке — предпросмотр пути (TU), повторный тап — идти.</li>
            <li>• Режим «Выстрел»/«Прицел»: тап по пришельцу — огонь.</li>
            <li>• Долгое нажатие на пришельца — открыть досье.</li>
            <li>• «Конец хода» — ход пришельцев (с реакционным огнём).</li>
          </ul>
        </div>
        <div>
          <SectionTitle>Обозначения</SectionTitle>
          <ul className="space-y-1 text-[10.5px] text-ufo-text/90">
            <li>• <b className="text-ufo-accent2">TU</b> — очки действий: движение 4/6, выстрел 18–80.</li>
            <li>• <b className="text-ufo-accent">Зелёная полоса</b> — здоровье, красная — враг.</li>
            <li>• Туман войны: тёмные клетки — неразведанные, серые — вне видимости.</li>
            <li>• Огонь и дым распространяются и наносят урон.</li>
            <li>• Взрывы разрушают стены, деревья и ящики.</li>
          </ul>
          <SectionTitle>Советы</SectionTitle>
          <ul className="space-y-1 text-[10.5px] text-ufo-text/90">
            <li>• Приседание даёт +5 к точности и −15% к шансу попасть по вам.</li>
            <li>• Не тратьте все TU — оставьте на реакционный огонь.</li>
            <li>• Сектоиды бьют по морали: следите за пси-атаками.</li>
          </ul>
          <div className="mt-3">
            <RetroButton onClick={() => setPanel(null)}>Понятно{screen === 'battle' ? '' : ''}</RetroButton>
          </div>
        </div>
      </div>
    </PanelShell>
  );
}

export function InterceptionModal() {
  const data = useGame((s) => s.lastInterception);
  const close = useGame((s) => s.closeInterception);
  const geo = useGame((s) => s.geo);
  if (!data) return null;
  const ufo = geo.contacts.find((c) => c.id === data.ufoId);
  return (
    <Modal
      title={`Воздушный бой · ${data.craftName}`}
      onClose={close}
      testId="panel-interception"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[10px] text-ufo-dim">
            {data.result === 'win' ? 'Цель уничтожена. Обломки доступны для высадки.' : 'Цель ушла. Перехватчик на базе.'}
          </span>
          <div className="flex gap-1">
            {data.result === 'win' && ufo && (
              <RetroButton
                onClick={() => {
                  close();
                  useGame.getState().startUfoMission(ufo.id);
                }}
              >
                ☠ Высадиться на обломки
              </RetroButton>
            )}
            <RetroButton onClick={close}>Закрыть</RetroButton>
          </div>
        </div>
      }
    >
      <div className="space-y-1 font-mono text-[10.5px]">
        {data.log.map((line, i) => (
          <div key={i} className={line.includes('сбит') ? 'text-ufo-accent' : 'text-ufo-text/85'}>
            &gt; {line}
          </div>
        ))}
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/*  Рюкзак бойца                                                       */
/* ------------------------------------------------------------------ */

function itemSprite(itemId: string, kind: string): string {
  if (kind === 'armor') return 'armor';
  if (itemId === 'grenade') return 'grenade';
  if (itemId === 'medkit') return 'medkit';
  if (kind === 'ammo') return 'ammo';
  return 'armor';
}

/** Экран рюкзака: оружие, броня и снаряжение бойца. */
export function LoadoutPanel() {
  const geo = useGame((s) => s.geo);
  const soldierId = useGame((s) => s.loadoutSoldierId);
  const setPanel = useGame((s) => s.setPanel);
  const setWeapon = useGame((s) => s.setSoldierWeapon);
  const equipArmor = useGame((s) => s.equipArmor);
  const addItemToSoldier = useGame((s) => s.addItemToSoldier);
  const removeItemFromSoldier = useGame((s) => s.removeItemFromSoldier);

  const soldier = geo.soldiers.find((s) => s.id === soldierId) ?? geo.soldiers[0];
  if (!soldier) {
    return (
      <PanelShell title="Рюкзак">
        <div className="text-[11px] text-ufo-dim">В казарме нет бойцов.</div>
      </PanelShell>
    );
  }

  const capacity = soldierCapacity(soldier);
  const weight = loadoutWeight(soldier);
  const free = Math.max(0, Math.round((capacity - weight) * 10) / 10);
  const overWeight = weight > capacity;
  const bag = soldierItems(soldier);
  const stock = availableItems(geo);
  const armorId = soldierArmorId(soldier);
  const weapon = getWeapon(soldier.weaponId);

  return (
    <PanelShell
      title={`Рюкзак · ${soldier.name}`}
      wide
      testId="panel-loadout"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-ufo-dim">
          <span>
            Вес {weight} / {capacity} кг · свободно {free} кг
          </span>
          <div className="flex items-center gap-1">
            <RetroButton onClick={() => setPanel('soldiers')} testId="loadout-back">
              ← К списку бойцов
            </RetroButton>
            <RetroButton onClick={() => setPanel(null)}>Закрыть</RetroButton>
          </div>
        </div>
      }
    >
      <div className="grid gap-2 sm:grid-cols-2">
        {/* Левая колонка: боец, оружие, броня */}
        <div className="space-y-2">
          <div className="hud-panel-flat px-2.5 py-2">
            <div className="flex items-baseline justify-between">
              <span className="text-[12px] text-ufo-accent">{soldier.name}</span>
              <span className="text-[9.5px] uppercase tracking-wider text-ufo-dim">{soldier.rank}</span>
            </div>
            <div className="mt-1 grid grid-cols-2 gap-x-3 gap-y-0.5 text-[10px] text-ufo-text/85">
              <span>HP: {soldier.maxHp}</span>
              <span>TU: {soldier.tu}</span>
              <span>Меткость: {soldier.accuracy}</span>
              <span>Реакция: {soldier.reaction}</span>
              <span>Выносливость: {soldier.strength}</span>
              <span>Броня: {armorValue(soldier)}</span>
            </div>
            <div className="mt-2">
              <div className="mb-1 flex items-center justify-between text-[9px] uppercase tracking-wider text-ufo-dim">
                <span>Грузоподъёмность</span>
                <span className={overWeight ? 'text-red-400' : 'text-ufo-accent'}>
                  {weight} / {capacity} кг
                </span>
              </div>
              <StatBar
                value={Math.min(weight, capacity)}
                max={capacity}
                color={overWeight ? '#ff6b6b' : weight / capacity > 0.85 ? '#ffcf5c' : '#5ce08a'}
              />
            </div>
          </div>

          <div>
            <SectionTitle>Оружие в руках</SectionTitle>
            <div className="flex items-center gap-2">
              <WeaponSilhouette sprite={weapon.sprite} size={54} />
              <select
                className="hud-input flex-1 !text-[10px]"
                value={soldier.weaponId}
                data-testid="loadout-weapon-select"
                onChange={(e) => setWeapon(soldier.id, e.target.value)}
              >
                {geo.unlockedWeapons.map((id) => {
                  const w = getWeapon(id);
                  return (
                    <option key={id} value={id}>
                      {w.name} · {w.weight} кг
                    </option>
                  );
                })}
              </select>
            </div>
            <div className="mt-1 text-[9px] leading-snug text-ufo-dim">{weapon.description}</div>
          </div>

          <div>
            <SectionTitle>Броня</SectionTitle>
            <div className="space-y-1">
              {stock
                .filter((item) => item.kind === 'armor')
                .map((armor) => {
                  const active = armor.id === armorId;
                  return (
                    <button
                      key={armor.id}
                      type="button"
                      data-testid={`armor-${armor.id}`}
                      onClick={() => equipArmor(soldier.id, armor.id)}
                      className={`hud-panel-flat flex w-full items-center gap-2 px-2 py-1.5 text-left transition-colors ${
                        active ? '!border-ufo-accent/70 bg-ufo-accent/10' : 'hover:border-ufo-accent/40'
                      }`}
                    >
                      <WeaponSilhouette sprite="armor" size={38} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[10.5px] text-ufo-text">{armor.name}</span>
                        <span className="block text-[9px] text-ufo-dim">
                          защита {armor.armor ?? 0} · вес {armor.weight} кг
                        </span>
                      </span>
                      <span className={`text-[8.5px] uppercase ${active ? 'text-ufo-accent' : 'text-ufo-dim'}`}>
                        {active ? 'надето' : 'надеть'}
                      </span>
                    </button>
                  );
                })}
            </div>
          </div>

          <div className="hud-panel-flat px-2.5 py-2 text-[9.5px] leading-snug text-ufo-dim">
            <div className="mb-1 text-[9px] uppercase tracking-wider text-ufo-accent/80">Справка</div>
            Грузоподъёмность равна выносливости. Гранаты и аптечки попадают в бой, запасные магазины
            увеличивают число перезарядок. Перегруз не позволяет брать новые предметы.
          </div>
        </div>

        {/* Правая колонка: рюкзак и склад */}
        <div className="space-y-2">
          <SectionTitle>Рюкзак</SectionTitle>
          <div className="space-y-1" data-testid="loadout-bag">
            {bag.length === 0 && (
              <div className="hud-panel-flat px-2 py-3 text-center text-[10px] text-ufo-dim">
                Рюкзак пуст. Добавьте снаряжение со склада базы.
              </div>
            )}
            {bag.map((entry) => {
              const def = getItem(entry.itemId);
              return (
                <div
                  key={entry.itemId}
                  data-testid={`bag-item-${entry.itemId}`}
                  className="hud-panel-flat flex items-center gap-2 px-2 py-1.5"
                >
                  <WeaponSilhouette sprite={itemSprite(def.id, def.kind)} size={36} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[10.5px] text-ufo-text">
                      {def.name}
                      {entry.count > 1 && <span className="text-ufo-accent"> ×{entry.count}</span>}
                    </span>
                    <span className="block text-[9px] text-ufo-dim">
                      {def.weight * entry.count} кг · {def.kind === 'ammo' ? `+${def.ammoCount} патронов` : 'снаряжение'}
                    </span>
                  </span>
                  <RetroButton
                    className="shrink-0 !px-1.5 !py-0.5 !text-[10px]"
                    onClick={() => removeItemFromSoldier(soldier.id, entry.itemId)}
                    testId={`bag-remove-${entry.itemId}`}
                    aria-label={`Убрать ${def.name}`}
                  >
                    −
                  </RetroButton>
                  <RetroButton
                    className="shrink-0 !px-1.5 !py-0.5 !text-[10px]"
                    onClick={() => addItemToSoldier(soldier.id, entry.itemId)}
                    testId={`bag-add-${entry.itemId}`}
                    aria-label={`Добавить ${def.name}`}
                  >
                    +
                  </RetroButton>
                </div>
              );
            })}
          </div>

          <SectionTitle>Склад базы</SectionTitle>
          <div className="max-h-[240px] space-y-1 overflow-y-auto pr-0.5" data-testid="loadout-stock">
            {stock
              .filter((item) => item.kind !== 'armor')
              .map((item) => {
                const fits = item.weight <= free;
                return (
                  <div key={item.id} className="hud-panel-flat flex items-center gap-2 px-2 py-1.5">
                    <WeaponSilhouette sprite={itemSprite(item.id, item.kind)} size={34} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[10px] text-ufo-text">{item.name}</span>
                      <span className="block truncate text-[9px] text-ufo-dim">
                        {item.weight} кг · {item.description}
                      </span>
                    </span>
                    <RetroButton
                      className="shrink-0 !px-1.5 !py-0.5 !text-[10px]"
                      disabled={!fits}
                      onClick={() => addItemToSoldier(soldier.id, item.id)}
                      testId={`stock-add-${item.id}`}
                      aria-label={`Добавить ${item.name}`}
                    >
                      +
                    </RetroButton>
                  </div>
                );
              })}
          </div>
        </div>
      </div>
    </PanelShell>
  );
}
