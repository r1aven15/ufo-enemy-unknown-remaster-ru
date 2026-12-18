import { chromium } from '@playwright/test';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', e => console.log('PAGEERROR:', e.message));
await page.goto('http://localhost:12000/', { waitUntil: 'load' });
await page.waitForTimeout(2000);
await page.getByTestId('menu-new-game').click();
await page.waitForTimeout(1500);
await page.getByTestId('geo-start-mission').click();
await page.waitForTimeout(3000);
const info = await page.evaluate(() => {
  const scene = window.__UFO_SCENE__;
  const keys = scene.textures.getTextureKeys();
  const probe = (k) => {
    const t = scene.textures.exists(k) ? scene.textures.get(k) : null;
    if (!t) return 'MISSING';
    const src = t.getSourceImage();
    return `${t.key} ${src.width}x${src.height}`;
  };
  return {
    count: keys.length,
    tiles: keys.filter(k => k.startsWith('tile-')),
    units: keys.filter(k => k.startsWith('unit-')),
    probeTile: probe('tile-grass-0'),
    probeUnit: probe('unit-soldier-none'),
    objs: keys.filter(k => k.startsWith('obj-'))
  };
});
console.log(JSON.stringify(info, null, 1));
await browser.close();
