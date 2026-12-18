import { useGame } from '../store/gameStore';
import { useUI, type BattleMode } from '../store/uiStore';
import { getWeapon } from '../game/registry';
import { RetroButton, StatBar, WeaponSilhouette } from './common';
import { hitChance } from '../game/battle';

function ActionButton({
  label,
  icon,
  onClick,
  active,
  disabled,
  testId,
  hint
}: {
  label: string;
  icon: string;
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  testId?: string;
  hint?: string;
}) {
  return (
    <button
      type="button"
      className="btn-retro !flex-col !gap-[1px] !px-0.5 !py-1"
      data-active={active ? 'true' : 'false'}
      disabled={disabled}
      onClick={onClick}
      title={hint ?? label}
      data-testid={testId}
    >
      <span className="text-[14px] leading-none">{icon}</span>
      <span className="whitespace-nowrap text-[7.5px] leading-none">{label}</span>
    </button>
  );
}

export function BattleHud() {
  const battle = useGame((s) => s.battle);
  const setPanel = useGame((s) => s.setPanel);
  const crouch = useGame((s) => s.crouch);
  const reload = useGame((s) => s.reload);
  const heal = useGame((s) => s.heal);
  const endTurn = useGame((s) => s.endTurn);
  const swapWeapon = useGame((s) => s.swapWeapon);
  const mode = useUI((s) => s.battleMode);
  const setMode = useUI((s) => s.setBattleMode);
  const aimed = useUI((s) => s.aimed);
  const setAimed = useUI((s) => s.setAimed);

  if (!battle) return null;
  const unit = battle.units.find((u) => u.id === battle.selectedId && u.alive);
  const weapon = unit ? getWeapon(unit.weaponId) : null;
  const enemies = battle.units.filter((u) => u.alive && u.faction === 'alien');
  const nearest = unit
    ? enemies
        .filter((e) => battle.visible[e.y]?.[e.x])
        .sort((a, b) => Math.hypot(a.x - unit.x, a.y - unit.y) - Math.hypot(b.x - unit.x, b.y - unit.y))[0]
    : undefined;
  const chance = unit && nearest ? hitChance(battle, unit, nearest, aimed ? 'aimed' : 'snap') : null;
  const lastLog = battle.log.slice(-3).reverse();

  const setModeSafe = (m: BattleMode) => {
    setMode(m);
    if (m === 'shoot') setAimed(false);
  };

  return (
    <>
      {/* Верхняя строка боя */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 safe-top safe-x">
        <div className="hud-panel pointer-events-auto mx-1 mt-1 flex items-center gap-2 px-2 py-1">
          <span className="truncate text-[11px] text-ufo-accent">{battle.mission.name}</span>
          <span className="text-[10px] uppercase tracking-wider text-ufo-dim">
            Ход {battle.turn}/{battle.mission.turnLimit}
          </span>
          <span
            className={`rounded px-1.5 py-[1px] text-[9px] uppercase tracking-wider ${
              battle.phase === 'player'
                ? 'bg-ufo-accent/15 text-ufo-accent'
                : battle.phase === 'alien'
                  ? 'bg-ufo-danger/20 text-ufo-danger'
                  : 'bg-ufo-warn/20 text-ufo-warn'
            }`}
          >
            {battle.phase === 'player'
              ? 'ваш ход'
              : battle.phase === 'alien'
                ? 'ход пришельцев'
                : battle.phase === 'victory'
                  ? 'победа'
                  : 'поражение'}
          </span>
          <span className="hidden text-[10px] text-ufo-dim sm:inline">
            Пришельцев: {enemies.length} · Отряд: {battle.units.filter((u) => u.alive && u.faction === 'xcom').length}
          </span>
          <div className="ml-auto flex gap-1">
            <RetroButton onClick={() => setPanel('ufopedia')} className="!px-2 !py-[3px] !text-[9px]" testId="battle-ufopedia">
              ▤ Уфопедия
            </RetroButton>
            <RetroButton onClick={() => setPanel('log')} className="!px-2 !py-[3px] !text-[9px]" testId="battle-log">
              ≡ Журнал
            </RetroButton>
            <RetroButton onClick={() => setPanel('help')} className="!px-2 !py-[3px] !text-[9px]">
              ?
            </RetroButton>
          </div>
        </div>
      </div>

      {/* Мини-журнал */}
      <div className="pointer-events-none absolute left-1 top-[52px] z-10 w-[240px] space-y-[2px]">
        {lastLog.map((entry) => (
          <div
            key={entry.id}
            className={`hud-panel-flat px-1.5 py-[2px] text-[9.5px] leading-tight ${
              entry.type === 'kill'
                ? 'text-ufo-danger'
                : entry.type === 'damage'
                  ? 'text-ufo-warn'
                  : entry.type === 'warn'
                    ? 'text-ufo-accent2'
                    : 'text-ufo-dim'
            }`}
          >
            {entry.text}
          </div>
        ))}
      </div>

      {/* Нижний HUD */}
      <div className="absolute inset-x-0 bottom-0 z-20 safe-bottom safe-x">
        <div className="hud-panel mx-1 mb-1 flex flex-wrap items-stretch gap-1.5 px-1.5 py-1.5">
          {/* Левая секция: оружие и патроны */}
          <div className="flex w-[clamp(92px,10vw,116px)] shrink-0 flex-col items-center justify-between border-r border-ufo-line/40 pr-1.5">
            <div className="text-[8.5px] uppercase tracking-[0.15em] text-ufo-dim">Оружие</div>
            <WeaponSilhouette sprite={weapon?.sprite ?? 'rifle'} size={72} />
            <div className="w-full text-center">
              <div className="text-[9px] uppercase tracking-wider text-ufo-dim">Патроны</div>
              <div className="text-[20px] font-bold leading-none text-ufo-accent" data-testid="hud-ammo">
                {unit?.ammo ?? 0}
                <span className="text-[11px] text-ufo-dim">/{weapon?.ammoMax ?? 0}</span>
              </div>
              <div className="text-[8.5px] text-ufo-dim" data-testid="hud-reserve">
                запас: {unit?.ammoReserve ?? 0} маг.
              </div>
            </div>
            <RetroButton onClick={reload} className="w-full !py-[2px] !text-[8.5px]" testId="hud-reload">
              ⟳ Перезарядка
            </RetroButton>
          </div>

          {/* Кнопки действий */}
          <div className="grid w-[clamp(150px,17vw,186px)] shrink-0 grid-cols-4 gap-[3px]">
            <ActionButton
              label="Идти"
              icon="⇢"
              active={mode === 'move'}
              onClick={() => setMode('move')}
              testId="act-move"
              hint="Режим перемещения (предпросмотр TU)"
            />
            <ActionButton label="Присесть" icon="⇩" active={unit?.stance === 'crouch'} onClick={crouch} testId="act-crouch" />
            <ActionButton
              label="Прицел"
              icon="◎"
              active={mode === 'shoot' && aimed}
              onClick={() => {
                setMode('shoot');
                setAimed(true);
              }}
              testId="act-aim"
              hint="Точный выстрел (больше TU, выше шанс)"
            />
            <ActionButton
              label="Огонь"
              icon="⌖"
              active={mode === 'shoot' && !aimed}
              onClick={() => {
                setMode('shoot');
                setAimed(false);
              }}
              testId="act-fire"
            />
            <ActionButton label="Бросок" icon="✦" active={mode === 'throw'} onClick={() => setMode('throw')} testId="act-throw" />
            <ActionButton label="Рюкзак" icon="▣" onClick={() => setPanel('inventory')} testId="act-inventory" />
            <ActionButton label="Лечить" icon="✚" active={mode === 'heal'} onClick={() => { setMode('heal'); heal(); }} testId="act-heal" />
            <button
              type="button"
              className="btn-retro !flex-col !gap-[1px] !border-ufo-warn/70 !px-1 !py-1 !text-ufo-warn"
              onClick={endTurn}
              disabled={battle.phase !== 'player'}
              data-testid="act-end-turn"
            >
              <span className="text-[15px] leading-none">⏭</span>
              <span className="text-[8.5px] leading-none">Конец хода</span>
            </button>
          </div>

          {/* Центр: боец */}
          <div className="min-w-[180px] flex-1 border-x border-ufo-line/40 px-2">
            {unit ? (
              <>
                <div className="flex items-baseline gap-2">
                  <span className="truncate text-[13px] font-bold text-ufo-accent" data-testid="hud-unit-name">
                    {unit.name}
                  </span>
                  <span className="text-[9px] uppercase tracking-wider text-ufo-dim">
                    {unit.stance === 'crouch' ? 'присел' : 'стоя'}
                  </span>
                  {chance !== null && (
                    <span className="ml-auto text-[10px] text-ufo-warn" data-testid="hud-chance">
                      Шанс: {chance}%
                    </span>
                  )}
                </div>
                <div className="mt-1 grid grid-cols-2 gap-x-2 gap-y-[2px]">
                  <StatBar label="HP" value={unit.hp} max={unit.maxHp} color="#5ce08a" />
                  <StatBar label="TU" value={unit.tu} max={unit.maxTu} color="#49b6ff" />
                  <StatBar label="Энергия" value={unit.energy} max={unit.maxEnergy} color="#ffd060" />
                  <StatBar label="Мораль" value={unit.morale} max={unit.maxMorale} color="#b07aff" />
                </div>
                <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0 text-[9px] text-ufo-dim">
                  <span>
                    Меткость: <b className="text-ufo-text">{unit.accuracy}</b>
                  </span>
                  <span>
                    Реакция: <b className="text-ufo-text">{unit.reaction}</b>
                  </span>
                  <span>
                    Выносливость: <b className="text-ufo-text">{unit.strength}</b>
                  </span>
                  <span>
                    Броня: <b className="text-ufo-text">{unit.armor}</b>
                  </span>
                  <span>
                    Убийств: <b className="text-ufo-text">{unit.kills}</b>
                  </span>
                </div>
              </>
            ) : (
              <div className="flex h-full items-center text-[11px] text-ufo-dim">
                Боец не выбран. Нажмите на оперативника на карте.
              </div>
            )}
          </div>

          {/* Правая секция: смена оружия */}
          <div className="flex w-[clamp(112px,13vw,152px)] shrink-0 flex-col gap-[2px]">
            <div className="text-[8.5px] uppercase tracking-[0.15em] text-ufo-dim">Быстрая смена</div>
            <div className="flex flex-1 flex-col gap-[2px] overflow-y-auto">
              {unit?.inventory.map((item) => {
                const w = getWeapon(item.weaponId);
                return (
                  <button
                    key={item.weaponId}
                    type="button"
                    onClick={() => swapWeapon(item.weaponId)}
                    className={`btn-retro !justify-between !px-1.5 !py-[2px] !text-[8.5px] ${
                      unit.weaponId === item.weaponId ? '!border-ufo-accent !text-ufo-accent' : ''
                    }`}
                    data-testid={`swap-${item.weaponId}`}
                  >
                    <span className="truncate">{w.name}</span>
                    <span className="text-ufo-dim">{item.ammo}</span>
                  </button>
                );
              })}
            </div>
            <div className="text-[8px] leading-tight text-ufo-dim/80">
              {mode === 'move'
                ? 'Тап по клетке: предпросмотр, повторный — идти'
                : mode === 'shoot'
                  ? 'Тап по пришельцу — огонь'
                  : mode === 'throw'
                    ? 'Тап по клетке — граната'
                    : 'Тап по себе/союзнику — лечение'}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
