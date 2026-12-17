import { useEffect, useRef } from 'react';
import Phaser from 'phaser';
import RexUIPlugin from 'phaser3-rex-plugins/templates/ui/ui-plugin.js';
import { GlobeScene } from '../scenes/GlobeScene';
import { BattleScene } from '../scenes/BattleScene';

/**
 * Phaser-канвас. Сцены переключаются в зависимости от экрана игры.
 * rexUI подключён плагином сцены (подсказки/диалоги в бою).
 */
export function GameCanvas({ screen }: { screen: 'geoscape' | 'battle' }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Phaser.Game | null>(null);
  const activeRef = useRef<string | null>(null);

  useEffect(() => {
    if (!containerRef.current || gameRef.current) return;
    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: containerRef.current,
      backgroundColor: '#04080c',
      scale: {
        mode: Phaser.Scale.RESIZE,
        autoCenter: Phaser.Scale.CENTER_BOTH,
        width: window.innerWidth,
        height: window.innerHeight
      },
      render: {
        antialias: true,
        powerPreference: 'high-performance',
        roundPixels: false
      },
      input: { activePointers: 3 },
      scene: [GlobeScene, BattleScene],
      plugins: {
        scene: [{ key: 'rexUI', plugin: RexUIPlugin as unknown as typeof Phaser.Plugins.ScenePlugin, mapping: 'rexUI' }]
      },
      audio: { noAudio: true }
    });
    gameRef.current = game;
    return () => {
      game.destroy(true);
      gameRef.current = null;
      activeRef.current = null;
    };
  }, []);

  useEffect(() => {
    const game = gameRef.current;
    if (!game) return;
    const key = screen === 'battle' ? 'Battle' : 'Globe';
    const start = () => {
      const current = activeRef.current;
      if (current && current !== key && game.scene.isActive(current)) game.scene.stop(current);
      if (!game.scene.isActive(key)) game.scene.start(key);
      activeRef.current = key;
    };
    if (game.isBooted) start();
    else game.events.once(Phaser.Core.Events.READY, start);
  }, [screen]);

  return <div id="game-canvas" ref={containerRef} className="absolute inset-0 z-0" />;
}
