import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { UfopediaPanel, AvengerPanel, SoldiersPanel, LoadoutPanel } from '../../src/ui/panels';
import { BattleHud } from '../../src/ui/BattleHud';
import { MainMenu } from '../../src/ui/MainMenu';
import { useGame } from '../../src/store/gameStore';
import { createBattle } from '../../src/game/battle';
import { createInitialGeo, makeTrainingMission } from '../../src/game/geoscape';

afterEach(() => cleanup());

describe('Интерфейс (русский язык)', () => {
  it('главное меню содержит кнопки на русском', () => {
    useGame.setState({ screen: 'menu', panel: null });
    render(<MainMenu />);
    expect(screen.getByTestId('menu-new-game')).toHaveTextContent('Новая игра');
    expect(screen.getByText(/UFO: Enemy Unknown/i)).toBeInTheDocument();
  });

  it('Уфопедия показывает досье Сектоида', () => {
    useGame.setState({ panel: 'ufopedia', selectedDossier: 'sectoid' });
    render(<UfopediaPanel />);
    expect(screen.getByTestId('dossier-name')).toHaveTextContent('Сектоид');
    expect(screen.getByTestId('dossier-text').textContent).toContain('псионическими');
  });

  it('окно «Мститель» показывает характеристики корабля', () => {
    useGame.setState({ panel: 'avenger' });
    render(<AvengerPanel />);
    const text = document.body.textContent ?? '';
    expect(text).toContain('Мститель');
    expect(text).toContain('5400');
    expect(text).toContain('1200');
    expect(text).toContain('Отсек БПЛА');
  });

  it('список бойцов показывает имена и статы', () => {
    useGame.setState({ panel: 'soldiers', geo: createInitialGeo(5) });
    render(<SoldiersPanel />);
    expect(document.body.textContent).toContain('Личный состав');
    expect(document.body.textContent).toContain('Иванов А.');
    expect(document.body.textContent).toContain('Меткость');
  });

  it('экран рюкзака показывает снаряжение и грузоподъёмность', () => {
    const geo = createInitialGeo(5);
    useGame.setState({ panel: 'loadout', loadoutSoldierId: geo.soldiers[0].id, geo });
    render(<LoadoutPanel />);
    const text = document.body.textContent ?? '';
    expect(screen.getByTestId('panel-loadout')).toBeInTheDocument();
    expect(text).toContain('Грузоподъёмность');
    expect(text).toContain('Осколочная граната');
    expect(text).toContain('Склад базы');
    expect(screen.getByTestId('armor-armor_kevlar')).toBeInTheDocument();
  });

  it('боевой HUD показывает имя бойца и патроны', () => {
    const geo = createInitialGeo(5);
    const battle = createBattle(makeTrainingMission(77), geo.soldiers.slice(0, 4));
    useGame.setState({ battle, screen: 'battle', panel: null });
    render(<BattleHud />);
    expect(screen.getByTestId('hud-unit-name')).toHaveTextContent(geo.soldiers[0].name);
    expect(screen.getByTestId('hud-ammo')).toHaveTextContent('20');
    expect(screen.getByTestId('act-end-turn')).toHaveTextContent('Конец хода');
    expect(screen.getByTestId('act-move')).toBeInTheDocument();
  });
});
