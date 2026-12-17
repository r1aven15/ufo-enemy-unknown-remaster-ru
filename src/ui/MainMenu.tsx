import { useEffect, useState } from 'react';
import { useGame } from '../store/gameStore';
import { RetroButton } from './common';
import { MODS, RESEARCH } from '../game/registry';

export function MainMenu() {
  const { newGame, loadSave, checkSave, hasSave, setPanel, panel, screen } = useGame();
  const [boot, setBoot] = useState(true);

  useEffect(() => {
    void checkSave();
    const timer = setTimeout(() => setBoot(false), 650);
    return () => clearTimeout(timer);
  }, [checkSave]);

  if (panel === 'ufopedia') return null;

  return (
    <div className="menu-bg scanlines relative flex h-full w-full flex-col items-center justify-center overflow-hidden safe-x">
      <div className="pointer-events-none absolute inset-0 grid-lines opacity-30" />
      <div className="pointer-events-none absolute left-1/2 top-1/2 h-[520px] w-[520px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(73,182,255,0.10),transparent_65%)]" />

      <div className="relative z-10 flex w-full max-w-[720px] flex-col items-center px-4">
        <div className="mb-1 text-[10px] uppercase tracking-[0.5em] text-ufo-dim">X-COM · 1999</div>
        <h1 className="title-glow text-center text-[clamp(22px,4.6vw,44px)] font-bold uppercase leading-none tracking-[0.14em] text-ufo-accent">
          UFO: Enemy Unknown
        </h1>
        <div className="mb-1 mt-2 text-center text-[11px] uppercase tracking-[0.42em] text-ufo-accent2/90">
          Ремастер · изометрические бои · русский интерфейс
        </div>

        <div className="mt-6 grid w-full grid-cols-1 gap-2 sm:grid-cols-2">
          <RetroButton
            testId="menu-new-game"
            onClick={() => newGame()}
            className="!text-[13px] !py-3"
            disabled={boot}
          >
            ▶ Новая игра
          </RetroButton>
          <RetroButton
            testId="menu-continue"
            onClick={() => void loadSave()}
            className="!text-[13px] !py-3"
            disabled={!hasSave}
            title={hasSave ? 'Загрузить автосохранение' : 'Сохранений нет'}
          >
            ⟳ Продолжить
          </RetroButton>
          <RetroButton testId="menu-ufopedia" onClick={() => setPanel('ufopedia')} className="!py-2.5">
            ▤ Уфопедия
          </RetroButton>
          <RetroButton testId="menu-help" onClick={() => setPanel('help')} className="!py-2.5">
            ? Управление
          </RetroButton>
        </div>

        <div className="hud-panel-flat mt-5 w-full px-3 py-2 text-[10.5px] leading-relaxed text-ufo-dim">
          <div className="mb-1 uppercase tracking-[0.2em] text-ufo-line">Сводка проекта</div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 sm:grid-cols-4">
            <span>Модов: {MODS.length}</span>
            <span>Исследований: {RESEARCH.length}</span>
            <span>Стек: Phaser 3 + React</span>
            <span>PWA + Android APK</span>
          </div>
        </div>

        <div className="mt-4 text-center text-[10px] text-ufo-dim/70">
          Фанатский ремастер. Не связан с MicroProse / 2K. Все тексты на русском языке.
        </div>
      </div>

      {boot && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/90">
          <div className="text-[11px] uppercase tracking-[0.4em] text-ufo-accent">Инициализация X-COM…</div>
          <div className="mt-3 h-[3px] w-56 overflow-hidden bg-ufo-line2">
            <div className="h-full w-1/2 animate-pulse bg-ufo-accent" />
          </div>
        </div>
      )}
      <div className="absolute bottom-1 right-2 text-[9px] uppercase tracking-widest text-ufo-dim/50">
        {screen === 'menu' ? 'v1.0.0' : ''}
      </div>
    </div>
  );
}
