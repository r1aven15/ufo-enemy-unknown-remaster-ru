import { expect, test } from '@playwright/test';
import { battleState, cameraState, mutateBattle, pinchZoom, tileToScreen, touchDrag } from './helpers';

test.describe('Вертикальный срез игры', () => {
  test('меню → глобус → бой → победа → глобус', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });

    await page.goto('/');
    await expect(page.getByTestId('menu-new-game')).toBeVisible();
    await expect(page).toHaveTitle(/UFO/);
    await page.screenshot({ path: 'tests/screenshots/01-menu.png' });

    // Новая игра → геоскейп с глобусом
    await page.getByTestId('menu-new-game').click();
    await expect(page.getByTestId('geo-start-mission')).toBeVisible();
    await expect(page.getByTestId('geo-research')).toBeVisible();
    await page.waitForTimeout(1200);
    await page.screenshot({ path: 'tests/screenshots/02-geoscape.png' });

    // Уфопедия на глобусе
    await page.getByTestId('geo-ufopedia').click();
    await expect(page.getByTestId('panel-ufopedia')).toBeVisible();
    await expect(page.getByTestId('dossier-name')).toHaveText('Сектоид');
    await page.screenshot({ path: 'tests/screenshots/03-ufopedia.png' });
    await page.getByTestId('close-modal').click();

    // Запуск учебной миссии
    await page.getByTestId('geo-start-mission').click();
    await expect(page.getByTestId('hud-unit-name')).toBeVisible();
    await page.waitForTimeout(1500);
    await page.screenshot({ path: 'tests/screenshots/04-battle.png' });

    const initial = await battleState(page);
    expect(initial.units.filter((u: any) => u.faction === 'xcom')).toHaveLength(4);
    expect(initial.units.filter((u: any) => u.faction === 'alien')).toHaveLength(3);

    // Перемещение: тап по клетке → предпросмотр → подтверждение
    const soldier = initial.units.find((u: any) => u.faction === 'xcom');
    const dest = { x: soldier.x, y: soldier.y - 1 };
    const screenPos = await tileToScreen(page, dest.x, dest.y);
    expect(screenPos).not.toBeNull();
    if (screenPos) {
      await page.mouse.click(screenPos.x, screenPos.y);
      await page.waitForTimeout(350);
      await page.mouse.click(screenPos.x, screenPos.y);
      await page.waitForTimeout(900);
    }
    const afterMove = await battleState(page);
    const movedSoldier = afterMove.units.find((u: any) => u.id === soldier.id);
    expect(movedSoldier.tu).toBeLessThan(soldier.tu);

    // Стрельба: ставим пришельца рядом и стреляем по нему тапом
    await mutateBattle(
      page,
      `const s = battle.units.find(u => u.faction === 'xcom');
       const a = battle.units.find(u => u.faction === 'alien');
       a.x = s.x + 1; a.y = s.y;
       const t = battle.tiles[a.y][a.x];
       t.walkable = true; t.object = 'none'; t.opaque = false;
       battle.selectedId = s.id;`
    );
    await page.waitForTimeout(400);
    const stateBeforeShot = await battleState(page);
    const alien = stateBeforeShot.units.find((u: any) => u.faction === 'alien');
    const alienPos = await tileToScreen(page, alien.x, alien.y);
    expect(alienPos).not.toBeNull();
    if (alienPos) {
      await page.mouse.click(alienPos.x, alienPos.y);
      await page.waitForTimeout(900);
    }
    const afterShot = await battleState(page);
    expect(afterShot.stats.shots).toBeGreaterThan(stateBeforeShot.stats.shots);
    await page.screenshot({ path: 'tests/screenshots/05-battle-shot.png' });

    // Конец хода → ход пришельцев → возврат управления
    await page.getByTestId('act-end-turn').click();
    await page.waitForTimeout(4500);
    const afterTurn = await battleState(page);
    expect(afterTurn.turn).toBeGreaterThanOrEqual(2);
    expect(['player', 'victory', 'defeat']).toContain(afterTurn.phase);

    // Принудительная победа для проверки экрана результата и возврата на глобус
    await mutateBattle(
      page,
      `battle.units.filter(u => u.faction === 'alien').forEach(u => { u.alive = false; u.hp = 0; });
       battle.phase = 'victory';`
    );
    await expect(page.getByTestId('battle-result')).toBeVisible();
    await expect(page.getByTestId('battle-result-title')).toHaveText('Победа');
    await page.screenshot({ path: 'tests/screenshots/06-victory.png' });

    await page.getByTestId('battle-return').click();
    await expect(page.getByTestId('geo-start-mission')).toBeVisible();
    await page.waitForTimeout(800);
    await page.screenshot({ path: 'tests/screenshots/07-back-to-geo.png' });

    expect(errors.filter((e) => !e.includes('favicon'))).toEqual([]);
  });

  test('панели: исследования, личный состав, Мститель, моды', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('menu-new-game').click();
    await expect(page.getByTestId('geo-research')).toBeVisible();

    await page.getByTestId('geo-research').click();
    await expect(page.getByTestId('panel-research')).toBeVisible();
    await expect(page.getByTestId('research-alien_alloys')).toBeVisible();
    await page.getByTestId('start-research-alien_alloys').click();
    await page.screenshot({ path: 'tests/screenshots/08-research.png' });
    await page.getByTestId('close-modal').click();

    await page.getByTestId('geo-soldiers').click();
    await expect(page.getByTestId('panel-soldiers')).toBeVisible();
    await expect(page.getByTestId('hire-soldier')).toBeVisible();
    await page.getByTestId('hire-soldier').click();
    await page.screenshot({ path: 'tests/screenshots/09-soldiers.png' });
    await page.getByTestId('close-modal').click();

    await page.getByTestId('geo-avenger').click();
    await expect(page.getByTestId('panel-avenger')).toBeVisible();
    await expect(page.getByTestId('panel-avenger')).toContainText('5400');
    await page.screenshot({ path: 'tests/screenshots/10-avenger.png' });
    await page.getByTestId('close-modal').click();
  });

  test('перехват НЛО с глобуса', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('menu-new-game').click();
    await expect(page.getByTestId('geo-start-mission')).toBeVisible();

    // Спавним обнаруженный НЛО прямо в состоянии и запускаем перехват.
    await page.evaluate(() => {
      const api = (window as unknown as { __UFO__: any }).__UFO__;
      const store = api.useGame;
      const geo = JSON.parse(JSON.stringify(store.getState().geo));
      geo.contacts.push({
        id: 'ufo-e2e',
        lat: 40,
        lon: 20,
        speed: 1200,
        size: 'small',
        detected: true,
        hull: 40,
        maxHull: 40,
        mission: { id: 'm1', name: 'Тест', type: 'ufo_crash', aliens: [{ kind: 'sectoid', count: 3 }], seed: 5, turnLimit: 30 },
        shotDown: false,
        landed: false
      });
      store.setState({ geo });
    });
    await page.waitForTimeout(900);
    await page.getByTestId('ufo-contact-ufo-e2e').click();
    await page.getByTestId('geo-intercept').click();
    await expect(page.getByTestId('panel-interception')).toBeVisible();
    await page.screenshot({ path: 'tests/screenshots/11-interception.png' });
    await page.getByTestId('panel-interception').getByText('Закрыть').click();
    await expect(page.getByTestId('geo-start-mission')).toBeVisible();
  });

  test('мышь: панорама и зум камеры', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop-chromium', 'проверка мыши только для десктопа');
    await page.goto('/');
    await page.getByTestId('menu-new-game').click();
    await page.getByTestId('geo-start-mission').click();
    await expect(page.getByTestId('hud-unit-name')).toBeVisible();
    await page.waitForTimeout(1200);

    const before = await cameraState(page);
    await page.mouse.move(640, 300);
    await page.mouse.down();
    await page.mouse.move(500, 250, { steps: 12 });
    await page.mouse.up();
    await page.waitForTimeout(400);
    await page.mouse.move(640, 300);
    await page.mouse.wheel(0, -400);
    await page.waitForTimeout(400);
    const after = await cameraState(page);

    expect(Math.abs(after.scrollX - before.scrollX)).toBeGreaterThan(1);
    expect(after.zoom).toBeGreaterThan(before.zoom);
    await page.screenshot({ path: 'tests/screenshots/12-mouse-camera.png' });
  });

  test('тач: свайп-панорама и пинч-зум', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'android-landscape', 'проверка тач-жестов для мобильного проекта');
    await page.goto('/');
    await page.getByTestId('menu-new-game').click();
    await page.getByTestId('geo-start-mission').click();
    await expect(page.getByTestId('hud-unit-name')).toBeVisible();
    await page.waitForTimeout(1200);

    const before = await cameraState(page);
    await touchDrag(page, { x: 620, y: 260 }, { x: 470, y: 200 });
    await page.waitForTimeout(500);
    const afterDrag = await cameraState(page);
    expect(Math.abs(afterDrag.scrollX - before.scrollX)).toBeGreaterThan(1);

    await pinchZoom(page, { x: 600, y: 230 }, 100, 300);
    await page.waitForTimeout(500);
    const afterPinch = await cameraState(page);
    expect(afterPinch.zoom).toBeGreaterThan(afterDrag.zoom);
    await page.screenshot({ path: 'tests/screenshots/12-touch.png' });
  });
});
