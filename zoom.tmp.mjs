import { chromium } from '@playwright/test';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.goto('http://localhost:12000/', { waitUntil: 'load' });
await page.waitForTimeout(1800);
await page.getByTestId('menu-new-game').click();
await page.waitForTimeout(1200);
await page.getByTestId('geo-start-mission').click();
await page.waitForTimeout(3000);
// приближаем камеру к отряду
await page.evaluate(() => {
  const scene = window.__UFO_SCENE__;
  const b = scene.battle;
  const squad = b.units.filter(u => u.faction === 'xcom' && u.alive);
  const avg = (f) => squad.reduce((s, u) => s + f(u), 0) / squad.length;
  const p = scene.tileWorld(avg(u => u.x), avg(u => u.y));
  scene.cameras.main.setZoom(1.6);
  scene.cameras.main.centerOn(p.x, p.y - 20);
});
await page.waitForTimeout(800);
await page.screenshot({ path: '/tmp/battle-zoom.png' });
await page.screenshot({ path: '/tmp/battle-full.png' });
await browser.close();
