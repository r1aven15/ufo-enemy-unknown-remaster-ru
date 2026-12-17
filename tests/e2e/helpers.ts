import type { Page } from '@playwright/test';

export interface Vec {
  x: number;
  y: number;
}

/** Экранные координаты изометрической клетки (через отладочный доступ к сцене). */
export async function tileToScreen(page: Page, tileX: number, tileY: number): Promise<Vec | null> {
  return page.evaluate(
    ([tx, ty]) => {
      const scene = (window as unknown as { __UFO_SCENE__?: any }).__UFO_SCENE__;
      if (!scene) return null;
      const p = scene.tileWorld(tx, ty);
      const cam = scene.cameras.main;
      return { x: (p.x - cam.worldView.x) * cam.zoom, y: (p.y - cam.worldView.y) * cam.zoom };
    },
    [tileX, tileY]
  );
}

export async function battleState(page: Page): Promise<any> {
  return page.evaluate(() => {
    const api = (window as unknown as { __UFO__: any }).__UFO__;
    return JSON.parse(JSON.stringify(api.useGame.getState().battle));
  });
}

export async function mutateBattle(page: Page, fn: string): Promise<void> {
  await page.evaluate((body) => {
    const api = (window as unknown as { __UFO__: any }).__UFO__;
    const store = api.useGame;
    const battle = JSON.parse(JSON.stringify(store.getState().battle));
    // eslint-disable-next-line no-new-func
    new Function('battle', body)(battle);
    store.setState({ battle });
  }, fn);
}

/** Синтетический свайп одним пальцем по канвасу (Phaser слушает touch-события). */
export async function touchDrag(page: Page, from: Vec, to: Vec): Promise<void> {
  await page.evaluate(
    ([fx, fy, tx, ty]) => {
      const canvas = document.querySelector('canvas');
      if (!canvas) return;
      const make = (type: string, x: number, y: number, active: boolean) => {
        const touch = new Touch({ identifier: 7, target: canvas, clientX: x, clientY: y, pageX: x, pageY: y });
        canvas.dispatchEvent(
          new TouchEvent(type, {
            bubbles: true,
            cancelable: true,
            touches: active ? [touch] : [],
            targetTouches: active ? [touch] : [],
            changedTouches: [touch]
          })
        );
      };
      make('touchstart', fx, fy, true);
      const steps = 10;
      for (let i = 1; i <= steps; i++) {
        make('touchmove', fx + ((tx - fx) * i) / steps, fy + ((ty - fy) * i) / steps, true);
      }
      make('touchend', tx, ty, false);
    },
    [from.x, from.y, to.x, to.y]
  );
}

/** Синтетический пинч-зум двумя пальцами. */
export async function pinchZoom(page: Page, center: Vec, startDistance: number, endDistance: number): Promise<void> {
  await page.evaluate(
    ([cx, cy, start, end]) => {
      const canvas = document.querySelector('canvas');
      if (!canvas) return;
      const make = (type: string, spread: number, active: boolean) => {
        const t1 = new Touch({ identifier: 11, target: canvas, clientX: cx - spread, clientY: cy, pageX: cx - spread, pageY: cy });
        const t2 = new Touch({ identifier: 12, target: canvas, clientX: cx + spread, clientY: cy, pageX: cx + spread, pageY: cy });
        const list = active ? [t1, t2] : [];
        canvas.dispatchEvent(
          new TouchEvent(type, {
            bubbles: true,
            cancelable: true,
            touches: list,
            targetTouches: list,
            changedTouches: [t1, t2]
          })
        );
      };
      make('touchstart', start / 2, true);
      const steps = 10;
      for (let i = 1; i <= steps; i++) {
        make('touchmove', (start + ((end - start) * i) / steps) / 2, true);
      }
      make('touchend', end / 2, false);
    },
    [center.x, center.y, startDistance, endDistance]
  );
}

export async function cameraState(page: Page): Promise<{ zoom: number; scrollX: number; scrollY: number }> {
  return page.evaluate(() => {
    const scene = (window as unknown as { __UFO_SCENE__: any }).__UFO_SCENE__;
    const cam = scene.cameras.main;
    return { zoom: cam.zoom, scrollX: cam.scrollX, scrollY: cam.scrollY };
  });
}
