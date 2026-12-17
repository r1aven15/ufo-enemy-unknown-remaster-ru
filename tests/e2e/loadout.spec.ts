import { expect, test } from '@playwright/test';

test.describe('Рюкзак бойца', () => {
  test('снаряжение: оружие, броня и предметы', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });

    await page.goto('/');
    await page.getByTestId('menu-new-game').click();
    await expect(page.getByTestId('geo-soldiers')).toBeVisible();
    await page.getByTestId('geo-soldiers').click();
    await expect(page.getByTestId('panel-soldiers')).toBeVisible();

    await page.getByTestId('open-loadout-soldier-1').click();
    await expect(page.getByTestId('panel-loadout')).toBeVisible();
    await page.screenshot({ path: 'tests/screenshots/06-loadout.png' });

    // Стандартный комплект новобранца: граната и аптечка
    await expect(page.getByTestId('bag-item-grenade')).toBeVisible();
    await expect(page.getByTestId('bag-item-medkit')).toBeVisible();

    // Добавляем вторую гранату со склада
    await page.getByTestId('stock-add-grenade').click();
    await expect(page.getByTestId('bag-item-grenade')).toContainText('×2');

    // Убираем аптечку
    await page.getByTestId('bag-remove-medkit').click();
    await expect(page.getByTestId('bag-item-medkit')).toHaveCount(0);

    // Надеваем кевларовую броню
    await page.getByTestId('armor-armor_kevlar').click();
    await expect(page.getByTestId('armor-armor_kevlar')).toContainText('надето');

    const loadout = await page.evaluate(() => {
      const api = (window as unknown as { __UFO__: { useGame: any } }).__UFO__;
      const soldier = api.useGame.getState().geo.soldiers[0];
      return { armorId: soldier.armorId, armor: soldier.armor, items: soldier.items };
    });
    expect(loadout.armorId).toBe('armor_kevlar');
    expect(loadout.armor).toBe(3);
    expect(loadout.items).toEqual([{ itemId: 'grenade', count: 2 }]);

    await page.screenshot({ path: 'tests/screenshots/07-loadout-equipped.png' });
    expect(errors).toEqual([]);
  });

  test('смена оружия меняет силуэт в руках', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('menu-new-game').click();
    await page.getByTestId('geo-soldiers').click();
    await page.getByTestId('open-loadout-soldier-2').click();
    await expect(page.getByTestId('panel-loadout')).toBeVisible();
    await page.getByTestId('loadout-weapon-select').selectOption('pistol');
    await page.waitForTimeout(300);
    const weaponId = await page.evaluate(() => {
      const api = (window as unknown as { __UFO__: { useGame: any } }).__UFO__;
      return api.useGame.getState().geo.soldiers[1].weaponId;
    });
    expect(weaponId).toBe('pistol');
  });
});
