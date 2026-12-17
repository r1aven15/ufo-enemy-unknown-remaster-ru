import { chromium } from '@playwright/test';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.goto('http://localhost:12000/', { waitUntil: 'load' });
await page.waitForTimeout(1800);
await page.getByTestId('menu-new-game').click();
await page.waitForTimeout(1200);
await page.getByTestId('geo-start-mission').click();
await page.waitForTimeout(3000);
await page.evaluate(() => {
  const s = window.__UFO_SCENE__;
  s.cameras.main.setZoom(1.6);
  const p = s.tileWorld(8, 8);
  s.cameras.main.centerOn(p.x, p.y);
  s.overlay.setVisible(false);
});
await page.waitForTimeout(600);
await page.screenshot({ path: '/tmp/no-overlay2.png' });
await browser.close();
