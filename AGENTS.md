# AGENTS.md — память проекта «UFO: Enemy Unknown — Ремастер»

## Что это
Браузерная PWA + Android APK: изометрический ремейк X-COM 1 (UFO: Enemy Unknown)
на React + TypeScript + Vite + Tailwind CSS 4 + Phaser 3 (+ phaser3-rex-plugins) + Zustand.
Весь интерфейс, данные и комментарии — на русском языке.

## Команды
- `npm run dev` — dev-сервер на порту 12000 (обязательный порт в этой среде).
- `npm run build` — `tsc --noEmit` + `vite build` (PWA, service worker через vite-plugin-pwa).
- `npm run preview` — предпросмотр собранной PWA на 12001.
- `npm run test` — `tsc --noEmit` + `vitest run` (юнит-тесты движка и UI).
- `npm run test:e2e` — Playwright (проекты `desktop-chromium` и `android-landscape`).
- `npm run android:apk` — сборка `dist/android/app-debug.apk` (нужны JDK 21 и Android SDK).

## Структура
- `src/game/*` — чистый TypeScript-движок без Phaser: `battle.ts` (бой, TU, реакции, ИИ),
  `geoscape.ts` (глобус, база, исследования, перехват), `pathfinding.ts` (A*), `los.ts`,
  `mapgen.ts` (процедурные карты), `registry.ts` (загрузка JSON + моды), `rng.ts`.
- `src/scenes/*` — Phaser-сцены: `GlobeScene` (глобус вручную на canvas-текстуре), `BattleScene` (изометрия).
- `src/store/*` — Zustand: `gameStore` (состояние + автосейв), `uiStore` (режимы HUD).
- `src/ui/*` — React-компоненты HUD и окон (ретро-панели, `hud-panel`/`btn-retro` в `src/styles/index.css`).
- `src/data/base/*.json` — данные оружия/пришельцев/кораблей/исследований; `src/data/mods/*.json` — моды.

## Важные детали
- Сцены Phaser перезапускаются: в `create()` обязательно очищать текстуры (`textures.remove`) и спрайт-мапы.
- `window.__UFO__` (стор) и `window.__UFO_SCENE__` (сцена боя) — отладочный доступ для e2e-тестов.
- Изометрия: `QuadGrid` (halfW=32, halfH=16); мир-координаты считаются `tileWorld(x, y)`.
- Геоскейп-глобус: маска суши сэмплируется по `lon + 180` (0..360) — не забывать смещение.
- Android: `sensorLandscape`, immersive-режим в `MainActivity.java`, `local.properties` не коммитится.

## Правило отчётов
После каждого изменения выдавать пользователю рабочие ссылки для проверки:
- dev (горячая перезагрузка): https://work-1-rvbzekoecovzeluk.prod-runtime.all-hands.dev/ (порт 12000, `npm run dev`);
- production PWA: https://work-2-rvbzekoecovzeluk.prod-runtime.all-hands.dev/ (порт 12001, `npm run preview`);
- APK на телефон: https://work-2-rvbzekoecovzeluk.prod-runtime.all-hands.dev/download/app-debug.apk
  (файл `dist/download/app-debug.apk`, обновляется `npm run apk:publish`).
Держать оба сервера запущенными в фоне и проверять их доступность `curl -o /dev/null -w "%{http_code}"`.
