import { useEffect } from 'react';
import { useGame } from './store/gameStore';
import { GameCanvas } from './components/GameCanvas';
import { MainMenu } from './ui/MainMenu';
import { GeoHud } from './ui/GeoHud';
import { BattleHud } from './ui/BattleHud';
import { BattleResult } from './ui/BattleResult';
import { Toasts } from './ui/Toasts';
import {
  AvengerPanel,
  BasePanel,
  HelpPanel,
  InterceptionModal,
  InventoryPanel,
  LoadoutPanel,
  LogPanel,
  ModsPanel,
  ResearchPanel,
  SoldiersPanel,
  UfopediaPanel
} from './ui/panels';

export default function App() {
  const screen = useGame((s) => s.screen);
  const panel = useGame((s) => s.panel);
  const speed = useGame((s) => s.geo.speed);
  const tickGeo = useGame((s) => s.tickGeo);

  // Игровое время геоскейпа: 1 тик в секунду, скорость — минуты за тик.
  useEffect(() => {
    if (screen !== 'geoscape' || speed <= 0) return;
    const timer = window.setInterval(() => tickGeo(speed), 1000);
    return () => window.clearInterval(timer);
  }, [screen, speed, tickGeo]);

  return (
    <div className="relative h-full w-full overflow-hidden bg-ufo-bg text-ufo-text">
      {screen === 'menu' ? (
        <MainMenu />
      ) : (
        <>
          <GameCanvas screen={screen === 'battle' ? 'battle' : 'geoscape'} />
          {screen === 'geoscape' && <GeoHud />}
          {screen === 'battle' && (
            <>
              {/* Атмосферный слой: виньетка и мягкие сканлайны поверх карты */}
              <div className="battle-atmosphere" aria-hidden />
              <BattleHud />
              <BattleResult />
            </>
          )}
        </>
      )}

      {panel === 'base' && <BasePanel />}
      {panel === 'research' && <ResearchPanel />}
      {panel === 'soldiers' && <SoldiersPanel />}
      {panel === 'ufopedia' && <UfopediaPanel />}
      {panel === 'avenger' && <AvengerPanel />}
      {panel === 'inventory' && <InventoryPanel />}
      {panel === 'loadout' && <LoadoutPanel />}
      {panel === 'log' && <LogPanel />}
      {panel === 'mods' && <ModsPanel />}
      {panel === 'help' && <HelpPanel />}
      {panel === 'interception' && <InterceptionModal />}

      <Toasts />
    </div>
  );
}
