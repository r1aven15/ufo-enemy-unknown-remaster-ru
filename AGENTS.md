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

## Сборка APK в этой песочнице
Android SDK и JDK в образе не предустановлены. Рабочая последовательность:
```bash
# JDK 21 (Temurin)
curl -sL -o /tmp/jdk21.tar.gz "https://api.adoptium.net/v3/binary/latest/21/ga/linux/x64/jdk/hotspot/normal/eclipse"
sudo mkdir -p /opt/jdk21 && sudo tar -xzf /tmp/jdk21.tar.gz -C /opt/jdk21 --strip-components=1
# Android cmdline-tools (распаковка через python3 zipfile: unzip в образе нет)
curl -sL -o /tmp/cmdline-tools.zip "https://dl.google.com/android/repository/commandlinetools-linux-11076708_latest.zip"
python3 -c "import zipfile; zipfile.ZipFile('/tmp/cmdline-tools.zip').extractall('/tmp/ct')"
sudo mkdir -p /opt/android-sdk/cmdline-tools && sudo mv /tmp/ct/cmdline-tools /opt/android-sdk/cmdline-tools/latest
sudo chown -R $USER:$USER /opt/android-sdk   # иначе sdkmanager не создаст install.properties
export JAVA_HOME=/opt/jdk21 ANDROID_HOME=/opt/android-sdk
yes | $ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager "platform-tools" "platforms;android-35" "build-tools;35.0.0"
echo "sdk.dir=$ANDROID_HOME" > android/local.properties
npm run android:apk
```
Сборка занимает ~1–2 минуты; APK кладётся в `dist/android/app-debug.apk` (в git разрешён через `!dist/android/app-debug.apk`).

## Графика и снаряжение (для будущих правок)
- Все спрайты рисуются в `src/game/textures.ts` на canvas: тайлы (`groundTile` с вариантами),
  объекты (`drawTree`/`drawRock`/`drawCrate`/обломки), юниты (`drawSoldier` с палитрами
  `SOLDIER_PALETTES` по типу брони, `drawSectoid`), туман (`fx-fog`), тени (`unit-shadow`).
- Анимация шага: текстуры `unit-soldier-<armor>-walk1/2` + анимы `walk-soldier-<armor>` в `BattleScene.createWalkAnimations`.
- Полосы HP/TU над юнитами рисуются в `drawOverlay` (BattleScene), а не спрайтами.
- Рюкзак: `src/game/loadout.ts` (вес, броня, предметы) → `gameStore` (`openLoadout`, `setSoldierWeapon`,
  `addItemToSoldier`, `removeItemFromSoldier`, `setSoldierArmor`) → `LoadoutPanel` в `src/ui/panels.tsx`.
  В бою комплект читается в `createBattle` (`battle.ts`): инвентарь, `ammoReserve`, `armorValue`.
- Модалка `Modal` использует `panel-scroll`: контент должен помещаться или прокручиваться;
  на телефоне в ландшафте включаются две колонки (`sm:grid-cols-2`).

## Правило отчётов: постоянные ссылки
Пользователь проверяет игру с GitHub, а не через временные runtime-URL. После каждого изменения:
1. Смёржить ветку в `master` (workflow `pages.yml` деплоит PWA автоматически).
2. Убедиться, что https://r1aven15.github.io/ufo-enemy-unknown-remaster-ru/ отдаёт новый бандл
   (`curl -s ... | grep -o 'assets/index-[A-Za-z0-9_-]*\.js'` — хэш должен совпасть с `dist/index.html`).
3. Обновить GitHub Release `latest` с APK, чтобы работала постоянная ссылка
   https://github.com/r1aven15/ufo-enemy-unknown-remaster-ru/releases/latest/download/app-debug.apk
   (`gh release upload`/`gh release create`).
4. В отчёте давать только эти две постоянные ссылки; временные runtime-URL — лишь как дополнение.
