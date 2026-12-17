import { useGame } from '../store/gameStore';
import { useUI } from '../store/uiStore';
import { RetroButton } from './common';
import { formatGameDate, formatMoney } from '../game/geoscape';

const SPEEDS: Array<{ value: number; label: string }> = [
  { value: 0, label: '❚❚' },
  { value: 1, label: '1×' },
  { value: 5, label: '5×' },
  { value: 30, label: '30×' },
  { value: 60, label: '60×' }
];

export function GeoHud() {
  const geo = useGame((s) => s.geo);
  const setSpeed = useGame((s) => s.setSpeed);
  const setPanel = useGame((s) => s.setPanel);
  const startTrainingMission = useGame((s) => s.startTrainingMission);
  const launchInterception = useGame((s) => s.launchInterception);
  const startUfoMission = useGame((s) => s.startUfoMission);
  const pushToast = useGame((s) => s.pushToast);
  const selectedUfoId = useUI((s) => s.selectedUfoId);
  const setSelectedUfo = useUI((s) => s.setSelectedUfo);

  const ufo = geo.contacts.find((c) => c.id === selectedUfoId);
  const detected = geo.contacts.filter((c) => c.detected && !c.shotDown);
  const crashed = geo.contacts.filter((c) => c.shotDown);
  const aliveSoldiers = geo.soldiers.filter((s) => s.status !== 'dead').length;

  return (
    <>
      {/* Верхняя панель */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 safe-top safe-x">
        <div className="hud-panel pointer-events-auto mx-1 mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-1.5">
          <div className="flex items-baseline gap-2">
            <span className="text-[10px] uppercase tracking-[0.25em] text-ufo-dim">X-COM</span>
            <span className="text-[12px] text-ufo-accent">{geo.base.name}</span>
          </div>
          <div className="text-[11px] text-ufo-text">{formatGameDate(geo.time)}</div>
          <div className="flex items-center gap-1">
            {SPEEDS.map((s) => (
              <RetroButton
                key={s.value}
                active={geo.speed === s.value}
                onClick={() => setSpeed(s.value)}
                className="!px-2 !py-[3px] !text-[10px]"
                testId={`speed-${s.value}`}
              >
                {s.label}
              </RetroButton>
            ))}
          </div>
          <div className="ml-auto flex items-center gap-3 text-[11px]">
            <span className="text-ufo-dim">
              Фонд: <b className="text-ufo-accent">{formatMoney(geo.funds)}</b>
            </span>
            <span className="text-ufo-dim">
              Очки: <b className="text-ufo-accent2">{geo.score}</b>
            </span>
            <span className="text-ufo-dim">
              Бойцы: <b className="text-ufo-text">{aliveSoldiers}</b>
            </span>
          </div>
        </div>
      </div>

      {/* Правая колонка кнопок */}
      <div className="absolute right-1 top-[64px] z-20 flex w-[122px] flex-col gap-1 safe-x">
        <RetroButton onClick={() => setPanel('base')} testId="geo-base">
          ⌂ База
        </RetroButton>
        <RetroButton onClick={() => setPanel('research')} testId="geo-research">
          ⚗ Исследования
        </RetroButton>
        <RetroButton onClick={() => setPanel('soldiers')} testId="geo-soldiers">
          ☗ Личный состав
        </RetroButton>
        <RetroButton onClick={() => setPanel('avenger')} testId="geo-avenger">
          ◈ Мститель
        </RetroButton>
        <RetroButton onClick={() => setPanel('ufopedia')} testId="geo-ufopedia">
          ▤ Уфопедия
        </RetroButton>
        <RetroButton onClick={() => setPanel('mods')}>▩ Моды</RetroButton>
        <RetroButton onClick={() => setPanel('help')}>? Помощь</RetroButton>
      </div>

      {/* Левая колонка: радар и контакты */}
      <div className="absolute left-1 top-[64px] z-20 w-[178px] safe-x">
        <div className="hud-panel px-2 py-1.5">
          <div className="mb-1 text-[9px] uppercase tracking-[0.2em] text-ufo-dim">Радар базы</div>
          <div className="text-[10px] leading-snug text-ufo-text">
            Радиус: <b className="text-ufo-accent">{3500 * geo.base.radar} км</b>
          </div>
          <div className="mt-1 text-[9px] uppercase tracking-wider text-ufo-dim">
            Обнаружено целей: {detected.length}
          </div>
          <div className="mt-1 flex flex-col gap-1">
            {detected.slice(0, 4).map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedUfo(c.id)}
                data-testid={`ufo-contact-${c.id}`}
                className={`btn-retro !justify-between !px-2 !py-1 !text-[10px] ${
                  selectedUfoId === c.id ? '!border-ufo-accent' : ''
                }`}
              >
                <span>{c.size === 'small' ? '◈ Малый' : c.size === 'medium' ? '◈ Средний' : '◈ Большой'}</span>
                <span className="text-ufo-danger">!</span>
              </button>
            ))}
            {detected.length === 0 && <div className="text-[9px] text-ufo-dim/70">Тишина в эфире…</div>}
          </div>
        </div>
      </div>

      {/* Нижняя панель действий */}
      <div className="absolute inset-x-0 bottom-0 z-20 safe-bottom safe-x">
        <div className="hud-panel mx-1 mb-1 flex flex-wrap items-end justify-between gap-2 px-3 py-2">
          <div className="flex flex-col gap-1">
            <div className="text-[9px] uppercase tracking-[0.2em] text-ufo-dim">Операции</div>
            <div className="flex flex-wrap gap-1">
              <RetroButton onClick={startTrainingMission} testId="geo-start-mission" className="!py-2 !px-3">
                ▶ Вылет на задание
              </RetroButton>
              <RetroButton onClick={() => setPanel('soldiers')} className="!py-2 !px-3">
                ☗ Отряд
              </RetroButton>
              <RetroButton
                onClick={() => {
                  if (crashed.length === 0) {
                    pushToast('Нет мест крушения. Сбейте НЛО перехватчиком.', 'warn');
                    return;
                  }
                  startUfoMission(crashed[0].id);
                }}
                className="!py-2 !px-3"
              >
                ☠ Обломки НЛО
              </RetroButton>
            </div>
          </div>

          <div className="flex flex-1 flex-wrap items-end justify-end gap-2">
            {ufo ? (
              <div className="hud-panel-flat fade-up flex items-center gap-2 px-2 py-1.5">
                <div className="text-[10px] leading-tight">
                  <div className="text-ufo-danger">ЦЕЛЬ: НЛО ({ufo.size})</div>
                  <div className="text-ufo-dim">
                    Корпус {ufo.hull}/{ufo.maxHull} · скорость {ufo.speed}
                  </div>
                </div>
                <RetroButton onClick={() => launchInterception(ufo.id, 'interceptor')} className="!py-1.5" testId="geo-intercept">
                  ➤ Перехват
                </RetroButton>
                {geo.availableCraft.includes('avenger') && (
                  <RetroButton onClick={() => launchInterception(ufo.id, 'avenger')} className="!py-1.5">
                    ◈ Мститель
                  </RetroButton>
                )}
                <RetroButton onClick={() => setSelectedUfo(null)} className="!px-2 !py-1.5">
                  ✕
                </RetroButton>
              </div>
            ) : (
              <div className="text-[10px] text-ufo-dim/80">
                Нажмите на глобус, чтобы выбрать цель · перетаскивание — вращение
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
