import { useGame } from '../store/gameStore';
import { RetroButton } from './common';

export function BattleResult() {
  const battle = useGame((s) => s.battle);
  const finish = useGame((s) => s.finishBattle);
  if (!battle || (battle.phase !== 'victory' && battle.phase !== 'defeat')) return null;
  const victory = battle.phase === 'victory';
  const xcom = battle.units.filter((u) => u.faction === 'xcom');
  const aliens = battle.units.filter((u) => u.faction === 'alien');
  const alive = xcom.filter((u) => u.alive);
  const accuracy = battle.stats.shots > 0 ? Math.round((battle.stats.hits / battle.stats.shots) * 100) : 0;

  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/80 p-3 safe-x" data-testid="battle-result">
      <div className="hud-panel fade-up w-full max-w-[560px] px-4 py-3">
        <div
          className={`mb-1 text-center text-[22px] font-bold uppercase tracking-[0.22em] ${
            victory ? 'text-ufo-accent title-glow' : 'text-ufo-danger'
          }`}
          data-testid="battle-result-title"
        >
          {victory ? 'Победа' : 'Поражение'}
        </div>
        <div className="mb-3 text-center text-[10.5px] uppercase tracking-[0.2em] text-ufo-dim">
          {battle.mission.name} · ход {battle.turn}
        </div>
        <div className="grid grid-cols-2 gap-x-4 text-[11px]">
          <div>
            <div className="mb-1 border-l-2 border-ufo-accent/70 pl-2 text-[9px] uppercase tracking-widest text-ufo-dim">
              Итоги
            </div>
            <div className="flex justify-between border-b border-ufo-line2/50 py-[2px]">
              <span className="text-ufo-dim">Уничтожено пришельцев</span>
              <b className="text-ufo-accent">{battle.stats.kills}</b>
            </div>
            <div className="flex justify-between border-b border-ufo-line2/50 py-[2px]">
              <span className="text-ufo-dim">Потери отряда</span>
              <b className="text-ufo-danger">{battle.stats.losses}</b>
            </div>
            <div className="flex justify-between border-b border-ufo-line2/50 py-[2px]">
              <span className="text-ufo-dim">Выстрелов / попаданий</span>
              <b className="text-ufo-text">
                {battle.stats.shots} / {battle.stats.hits}
              </b>
            </div>
            <div className="flex justify-between py-[2px]">
              <span className="text-ufo-dim">Точность отряда</span>
              <b className="text-ufo-text">{accuracy}%</b>
            </div>
          </div>
          <div>
            <div className="mb-1 border-l-2 border-ufo-accent/70 pl-2 text-[9px] uppercase tracking-widest text-ufo-dim">
              Выжившие
            </div>
            <div className="space-y-[2px] text-[10px]">
              {alive.map((u) => (
                <div key={u.id} className="flex justify-between">
                  <span className="text-ufo-text">{u.name}</span>
                  <span className="text-ufo-dim">
                    {u.hp}/{u.maxHp} HP · {u.kills} убийств
                  </span>
                </div>
              ))}
              {alive.length === 0 && <div className="text-ufo-danger">Все бойцы погибли.</div>}
            </div>
            <div className="mt-1 text-[9px] text-ufo-dim">
              Пришельцев осталось: {aliens.filter((a) => a.alive).length}
            </div>
          </div>
        </div>
        <div className="mt-3 flex justify-center">
          <RetroButton onClick={finish} className="!px-6 !py-2 !text-[12px]" testId="battle-return">
            Вернуться на глобус
          </RetroButton>
        </div>
      </div>
    </div>
  );
}
