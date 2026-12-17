import Phaser from 'phaser';
import QuadGrid from 'phaser3-rex-plugins/plugins/board/grid/quad/Quad.js';
import { TILE_H, TILE_W } from '../game/iso';
import { generateBattleTextures } from '../game/textures';
import { computeReachable, findPath } from '../game/pathfinding';
import { getWeapon } from '../game/registry';
import { hitChance, unitById } from '../game/battle';
import type { BattleState, BattleUnit } from '../game/types';
import { useGame, type BattleFxEvent } from '../store/gameStore';
import { useUI } from '../store/uiStore';

/**
 * Тактический бой: изометрическая карта, туман войны, предпросмотр пути,
 * реакция на тач (пинч-зум, перетаскивание, тапы).
 * Координатная сетка — изометрический QuadGrid из phaser3-rex-plugins.
 */
export class BattleScene extends Phaser.Scene {
  rexUI: any;
  private grid: any;
  private battle: BattleState | null = null;
  private objectLayer!: Phaser.GameObjects.Container;
  private unitLayer!: Phaser.GameObjects.Container;
  private fxLayer!: Phaser.GameObjects.Container;
  private overlay!: Phaser.GameObjects.Graphics;
  private fogTiles: Phaser.GameObjects.Image[] = [];
  private objectSprites = new Map<string, Phaser.GameObjects.Image>();
  private unitSprites = new Map<string, Phaser.GameObjects.Sprite>();
  private unitShadows = new Map<string, Phaser.GameObjects.Image>();
  private fireSprites = new Map<string, Phaser.GameObjects.Image>();
  private pendingMove: { x: number; y: number } | null = null;
  private activePointers = new Map<number, { x: number; y: number }>();
  private pinchStart = 0;
  private pinchZoom = 1;
  private pressStart = { x: 0, y: 0, time: 0, pointerId: -1 };
  private dragMoved = false;
  private alienTimer: Phaser.Time.TimerEvent | null = null;
  private tooltip: any;
  private unsubscribe?: () => void;
  private pathLabel?: Phaser.GameObjects.Text;

  constructor() {
    super('Battle');
  }

  create() {
    const state = useGame.getState().battle;
    if (!state) {
      this.scene.start('Globe');
      return;
    }
    this.battle = state;
    // Перезапуск сцены: чистим спрайты прошлой миссии.
    this.objectSprites.clear();
    this.unitSprites.clear();
    this.unitShadows.clear();
    this.fireSprites.clear();
    this.pendingMove = null;
    this.alienTimer?.remove();
    this.alienTimer = null;
    this.grid = new QuadGrid({ type: 'isometric', cellWidth: TILE_W, cellHeight: TILE_H, x: 0, y: 0 });
    generateBattleTextures(this);
    this.createWalkAnimations();

    this.add.rectangle(0, 0, 4000, 4000, 0x0a1410).setOrigin(0.5, 0.5).setDepth(-1000);
    this.objectLayer = this.add.container(0, 0);
    this.unitLayer = this.add.container(0, 0);
    this.fogTiles = [];
    this.overlay = this.add.graphics().setDepth(600);
    this.fxLayer = this.add.container(0, 0).setDepth(700);
    this.pathLabel = this.add
      .text(0, 0, '', {
        fontFamily: 'monospace',
        fontSize: '12px',
        color: '#c8ffe4',
        backgroundColor: '#06180fdd',
        padding: { x: 5, y: 3 }
      })
      .setOrigin(0.5)
      .setDepth(650)
      .setVisible(false);

    this.buildMap();
    this.buildUnits();
    this.setupCamera();
    this.setupTooltip();
    this.setupInput();

    this.unsubscribe = useGame.subscribe(() => this.syncFromState());
    this.events.once('shutdown', () => {
      this.unsubscribe?.();
      this.alienTimer?.remove();
      this.alienTimer = null;
      (window as unknown as { __UFO_SCENE__?: unknown }).__UFO_SCENE__ = undefined;
    });

    this.syncFromState();
    this.scale.on('resize', () => this.setupCamera(true), this);
    // Доступ для e2e-тестов (координаты клеток на экране).
    (window as unknown as { __UFO_SCENE__?: unknown }).__UFO_SCENE__ = this;
  }

  private tileWorld(x: number, y: number): { x: number; y: number } {
    return this.grid.getWorldXY(x, y, {});
  }

  private buildMap() {
    const battle = this.battle!;
    for (let y = 0; y < battle.height; y++) {
      for (let x = 0; x < battle.width; x++) {
        const tile = battle.tiles[y][x];
        const pos = this.tileWorld(x, y);
        const variant = Math.abs((x * 73856093) ^ (y * 19349663)) % 3;
        this.add
          .image(pos.x, pos.y, `tile-${tile.terrain}-${variant}`)
          .setOrigin(0.5, 0.5)
          .setDepth(-900);
      }
    }
    this.reconcileObjects();
  }

  /** Синхронизация объектов карты (разрушение стен, деревьев и т.д.). */
  private reconcileObjects() {
    const battle = this.battle!;
    for (let y = 0; y < battle.height; y++) {
      for (let x = 0; x < battle.width; x++) {
        const tile = battle.tiles[y][x];
        const key = `${x},${y}`;
        const existing = this.objectSprites.get(key);
        if (tile.object === 'none') {
          if (existing) {
            existing.destroy();
            this.objectSprites.delete(key);
            this.spawnSmoke(x, y);
          }
          continue;
        }
        const textureKey = tile.object === 'tree' && (x + y) % 2 === 0 ? 'obj-tree-2' : `obj-${tile.object}`;
        if (existing && existing.texture.key === textureKey) continue;
        if (existing) existing.destroy();
        const pos = this.tileWorld(x, y);
        const sprite = this.add
          .image(pos.x, pos.y + TILE_H / 2, textureKey)
          .setOrigin(0.5, 1)
          .setDepth((x + y) * 10 + 1);
        this.objectSprites.set(key, sprite);
      }
    }
    // Объекты в тумане войны затемняются или скрываются, как в оригинале.
    for (const [key, sprite] of this.objectSprites) {
      const [x, y] = key.split(',').map(Number);
      const visible = battle.visible[y]?.[x];
      if (visible) {
        sprite.clearTint().setAlpha(1);
      } else if (battle.explored[y]?.[x]) {
        sprite.setTint(0x2b3a42).setAlpha(0.92);
      } else {
        sprite.setAlpha(0);
      }
    }
    this.updateFireVisuals();
  }

  private updateFireVisuals() {
    const battle = this.battle!;
    const seen = new Set<string>();
    for (let y = 0; y < battle.height; y++) {
      for (let x = 0; x < battle.width; x++) {
        const tile = battle.tiles[y][x];
        const key = `${x},${y}`;
        if (tile.fire > 0) {
          seen.add(key);
          if (!this.fireSprites.has(key)) {
            const pos = this.tileWorld(x, y);
            const img = this.add
              .image(pos.x, pos.y, 'fx-fire')
              .setOrigin(0.5, 1)
              .setDepth((x + y) * 10 + 3)
              .setBlendMode(Phaser.BlendModes.ADD);
            this.tweens.add({
              targets: img,
              scaleY: { from: 0.85, to: 1.15 },
              scaleX: { from: 0.9, to: 1.05 },
              alpha: { from: 0.85, to: 1 },
              duration: 380,
              yoyo: true,
              repeat: -1
            });
            this.fireSprites.set(key, img);
          }
        }
        if (tile.smoke > 0 && !this.fireSprites.has(`s-${key}`)) {
          const pos = this.tileWorld(x, y);
          const img = this.add
            .image(pos.x, pos.y - 6, 'fx-smoke')
            .setOrigin(0.5, 1)
            .setDepth((x + y) * 10 + 4)
            .setAlpha(0.5);
          this.tweens.add({
            targets: img,
            y: img.y - 18,
            alpha: 0,
            duration: 2200,
            onComplete: () => img.destroy()
          });
          this.fireSprites.set(`s-${key}`, img);
        }
      }
    }
    for (const [key, sprite] of this.fireSprites) {
      if (key.startsWith('s-')) continue;
      if (!seen.has(key)) {
        sprite.destroy();
        this.fireSprites.delete(key);
      }
    }
  }

  private buildUnits() {
    for (const unit of this.battle!.units) this.createUnitSprite(unit);
  }

  /** Текстура бойца зависит от класса брони (без брони / кевлар / личная броня). */
  private unitTexture(unit: BattleUnit): string {
    if (unit.faction === 'xcom') {
      const armor = unit.armor >= 6 ? 'personal' : unit.armor >= 3 ? 'kevlar' : 'none';
      return `unit-soldier-${armor}`;
    }
    return `unit-${unit.kind}`;
  }

  private createUnitSprite(unit: BattleUnit) {
    const pos = this.tileWorld(unit.x, unit.y);
    const shadow = this.add
      .image(pos.x, pos.y + TILE_H / 2 - 2, 'unit-shadow')
      .setOrigin(0.5, 0.5)
      .setDepth((unit.x + unit.y) * 10 + 3)
      .setAlpha(0.85);
    this.unitShadows.set(unit.id, shadow);
    const sprite = this.add
      .sprite(pos.x, pos.y + TILE_H / 2 - 2, this.unitTexture(unit))
      .setOrigin(0.5, 1)
      .setDepth((unit.x + unit.y) * 10 + 5);
    this.unitSprites.set(unit.id, sprite);
  }

  private setupCamera(keepCenter = false) {
    const battle = this.battle!;
    const cam = this.cameras.main;
    const min = this.tileWorld(0, battle.height - 1);
    const max = this.tileWorld(battle.width - 1, 0);
    const left = min.x - TILE_W;
    const right = max.x + TILE_W;
    const top = -TILE_H * 2;
    const bottom = this.tileWorld(battle.width - 1, battle.height - 1).y + TILE_H * 4;
    cam.setBounds(left - 200, top - 200, right - left + 400, bottom - top + 400);
    if (!keepCenter) {
      const squad = battle.units.filter((u) => u.faction === 'xcom' && u.alive);
      const cx = squad.reduce((sum, u) => sum + this.tileWorld(u.x, u.y).x, 0) / Math.max(1, squad.length);
      const cy = squad.reduce((sum, u) => sum + this.tileWorld(u.x, u.y).y, 0) / Math.max(1, squad.length);
      const fit = Math.min(this.scale.width / 680, this.scale.height / 430);
      cam.setZoom(Phaser.Math.Clamp(fit, 0.6, 1.5));
      // Камера смотрит между отрядом и центром карты, чтобы было видно больше поля.
      const mapCenter = this.tileWorld(battle.width / 2, battle.height / 2);
      cam.centerOn(cx * 0.62 + mapCenter.x * 0.38, cy * 0.62 + mapCenter.y * 0.38 - 30);
    }
  }

  private setupTooltip() {
    const bg = this.rexUI.add
      .roundRectangle(0, 0, 10, 10, 8, 0x08140e, 0.94)
      .setStrokeStyle(1.5, 0x54c08a);
    const text = this.add.text(0, 0, '', {
      fontFamily: 'monospace',
      fontSize: '13px',
      color: '#d8ffe8',
      align: 'center'
    });
    this.tooltip = this.rexUI.add
      .label({ background: bg, text, space: { left: 10, right: 10, top: 6, bottom: 6 } })
      .setDepth(2000)
      .setVisible(false);
  }

  private showTooltip(x: number, y: number, message: string, ms = 1400) {
    if (!this.tooltip) return;
    this.tooltip.setText(message);
    this.tooltip.layout?.();
    const world = this.tileWorld(x, y);
    this.tooltip.setPosition(world.x, world.y - 54).setVisible(true).setAlpha(1);
    this.tweens.killTweensOf(this.tooltip);
    this.tweens.add({
      targets: this.tooltip,
      alpha: 0,
      delay: ms,
      duration: 350,
      onComplete: () => this.tooltip.setVisible(false)
    });
  }

  private setupInput() {
    this.input.addPointer(2);
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      this.activePointers.set(p.id, { x: p.x, y: p.y });
      this.dragMoved = false;
      this.pressStart = { x: p.x, y: p.y, time: this.time.now, pointerId: p.id };
      if (this.activePointers.size === 2) {
        const [a, b] = [...this.activePointers.values()];
        this.pinchStart = Math.hypot(a.x - b.x, a.y - b.y);
        this.pinchZoom = this.cameras.main.zoom;
      }
    });

    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!p.isDown) return;
      const prev = this.activePointers.get(p.id);
      if (!prev) return;
      this.activePointers.set(p.id, { x: p.x, y: p.y });
      if (this.activePointers.size >= 2) {
        const [a, b] = [...this.activePointers.values()];
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        if (this.pinchStart > 0) {
          const zoom = Phaser.Math.Clamp((this.pinchZoom * dist) / this.pinchStart, 0.45, 2.4);
          this.cameras.main.setZoom(zoom);
        }
        this.dragMoved = true;
        return;
      }
      const dx = p.x - prev.x;
      const dy = p.y - prev.y;
      if (Math.abs(p.x - this.pressStart.x) + Math.abs(p.y - this.pressStart.y) > 10) {
        this.dragMoved = true;
      }
      if (this.dragMoved) {
        const cam = this.cameras.main;
        cam.scrollX -= dx / cam.zoom;
        cam.scrollY -= dy / cam.zoom;
      }
    });

    const finish = (p: Phaser.Input.Pointer) => {
      this.activePointers.delete(p.id);
      if (this.activePointers.size < 2) this.pinchStart = 0;
      if (this.activePointers.size === 0 && !this.dragMoved) {
        this.handleTap(p);
      }
      this.dragMoved = false;
    };
    this.input.on('pointerup', finish);
    this.input.on('pointerupoutside', finish);

    this.input.on('wheel', (p: Phaser.Input.Pointer, _o: unknown, _dx: number, dy: number) => {
      const cam = this.cameras.main;
      cam.setZoom(Phaser.Math.Clamp(cam.zoom - dy * 0.0012, 0.45, 2.4));
    });
  }

  private pointerToTile(p: Phaser.Input.Pointer): { x: number; y: number } | null {
    const world = this.cameras.main.getWorldPoint(p.x, p.y);
    const tile = this.grid.getTileXY(world.x, world.y, {});
    if (tile.x < 0 || tile.y < 0 || tile.x >= this.battle!.width || tile.y >= this.battle!.height) return null;
    return { x: Math.round(tile.x), y: Math.round(tile.y) };
  }

  private unitAtTile(x: number, y: number): BattleUnit | undefined {
    return this.battle!.units.find((u) => u.alive && u.x === x && u.y === y);
  }

  private handleTap(p: Phaser.Input.Pointer) {
    const battle = this.battle;
    if (!battle) return;
    const tile = this.pointerToTile(p);
    if (!tile) return;
    const target = this.unitAtTile(tile.x, tile.y);
    const mode = useUI.getState().battleMode;
    const store = useGame.getState();
    const longPress = this.time.now - this.pressStart.time > 480;

    if (target && target.faction === 'alien') {
      if (longPress) {
        store.setDossier(target.kind);
        store.setPanel('ufopedia');
        return;
      }
      if (mode === 'throw') {
        store.throwGrenadeAt(tile.x, tile.y);
        return;
      }
      const selected = unitById(battle, battle.selectedId);
      if (selected && battle.phase === 'player') {
        const weapon = getWeapon(selected.weaponId);
        const wantAimed = useUI.getState().aimed;
        const aimed = wantAimed && selected.tu >= weapon.tuAimed;
        const chance = hitChance(battle, selected, target, aimed ? 'aimed' : 'snap');
        this.showTooltip(tile.x, tile.y, `Шанс: ${chance}%`);
        store.fireAt(target.id, aimed ? 'aimed' : 'snap');
      }
      return;
    }

    if (target && target.faction === 'xcom') {
      store.selectUnit(target.id);
      this.pendingMove = null;
      return;
    }

    if (mode === 'heal') {
      store.heal();
      return;
    }

    if (mode === 'move' && battle.phase === 'player') {
      const selected = unitById(battle, battle.selectedId);
      if (!selected) return;
      if (this.pendingMove && this.pendingMove.x === tile.x && this.pendingMove.y === tile.y) {
        store.moveSelectedTo(tile.x, tile.y);
        this.pendingMove = null;
        return;
      }
      const path = findPath(battle, { x: selected.x, y: selected.y }, tile, selected.tu);
      if (path) {
        this.pendingMove = { x: tile.x, y: tile.y };
        this.drawOverlay();
      } else {
        const reachable = computeReachable(battle, selected);
        if (reachable.has(tile.y * battle.width + tile.x)) {
          this.pendingMove = { x: tile.x, y: tile.y };
          this.drawOverlay();
        } else {
          this.showTooltip(tile.x, tile.y, 'Не хватает TU');
          store.pushToast('Не хватает очков действий для перехода.', 'warn');
        }
      }
    }
  }

  private syncFromState() {
    const battle = useGame.getState().battle;
    if (!battle) {
      this.scene.start('Globe');
      return;
    }
    const missionChanged = !this.battle || this.battle.mission.id !== battle.mission.id || this.battle.mission.seed !== battle.mission.seed;
    this.battle = battle;
    if (missionChanged) {
      this.scene.restart();
      return;
    }
    this.reconcileObjects();
    this.syncUnits();
    this.drawFog();
    this.drawOverlay();
    this.processEvents();
    this.updateAlienLoop();
  }

  private syncUnits() {
    const battle = this.battle!;
    for (const unit of battle.units) {
      let sprite = this.unitSprites.get(unit.id);
      if (!sprite) {
        this.createUnitSprite(unit);
        sprite = this.unitSprites.get(unit.id);
        if (!sprite) continue;
      }
      const pos = this.tileWorld(unit.x, unit.y);
      const targetX = pos.x;
      const targetY = pos.y + TILE_H / 2 - 2;
      const needsMove = Math.abs(sprite.x - targetX) > 1 || Math.abs(sprite.y - targetY) > 1;
      if (needsMove) {
        this.tweens.killTweensOf(sprite);
        this.tweens.add({
          targets: sprite,
          x: targetX,
          y: targetY,
          duration: 190,
          ease: 'Sine.easeInOut'
        });
      }
      sprite.setDepth((unit.x + unit.y) * 10 + 5);
      const visible = unit.faction === 'xcom' || battle.visible[unit.y]?.[unit.x];
      sprite.setVisible(unit.alive ? Boolean(visible) : true);
      sprite.setAlpha(unit.alive ? 1 : 0.32);
      if (!unit.alive) {
        this.stopWalk(unit, sprite);
        sprite.setTint(0x555555);
        sprite.setAngle(72);
        sprite.setDepth((unit.x + unit.y) * 10 + 2);
      } else {
        sprite.clearTint();
        sprite.setAngle(0);
        sprite.setScale(1, unit.stance === 'crouch' ? 0.82 : 1);
        if (needsMove) this.startWalk(unit, sprite);
        else this.stopWalk(unit, sprite);
      }
      const shadow = this.unitShadows.get(unit.id);
      if (shadow) {
        shadow.setDepth((unit.x + unit.y) * 10 + 3);
        shadow.setVisible(sprite.visible);
        shadow.setAlpha(unit.alive ? 0.85 : 0.25);
        shadow.setScale(unit.stance === 'crouch' ? 0.9 : 1);
      }
    }
  }

  /** Анимации шага: два кадра на каждую текстуру бойца и пришельца. */
  private createWalkAnimations() {
    const armorKeys = ['none', 'kevlar', 'personal'];
    for (const armor of armorKeys) {
      const key = `walk-soldier-${armor}`;
      if (this.anims.exists(key)) continue;
      this.anims.create({
        key,
        frames: [{ key: `unit-soldier-${armor}-walk1` }, { key: `unit-soldier-${armor}-walk2` }],
        frameRate: 7,
        repeat: -1
      });
    }
    for (const kind of ['sectoid', 'muton', 'floater']) {
      const key = `walk-${kind}`;
      if (this.anims.exists(key)) continue;
      this.anims.create({
        key,
        frames: [{ key: `unit-${kind}` }, { key: `unit-${kind}-walk1` }],
        frameRate: 5,
        repeat: -1
      });
    }
  }

  private walkAnimKey(unit: BattleUnit): string {
    if (unit.faction === 'xcom') {
      const armor = unit.armor >= 6 ? 'personal' : unit.armor >= 3 ? 'kevlar' : 'none';
      return `walk-soldier-${armor}`;
    }
    return `walk-${unit.kind}`;
  }

  private startWalk(unit: BattleUnit, sprite: Phaser.GameObjects.Sprite) {
    const key = this.walkAnimKey(unit);
    if (sprite.anims.currentAnim?.key !== key || !sprite.anims.isPlaying) {
      if (this.anims.exists(key)) sprite.play(key, true);
    }
  }

  private stopWalk(unit: BattleUnit, sprite: Phaser.GameObjects.Sprite) {
    if (sprite.anims.isPlaying) sprite.stop();
    const key = this.unitTexture(unit);
    if (sprite.texture.key !== key) sprite.setTexture(key);
  }

  /** Тени следуют за спрайтами во время анимации перемещения. */
  update() {
    for (const [id, sprite] of this.unitSprites) {
      const shadow = this.unitShadows.get(id);
      if (shadow) shadow.setPosition(sprite.x, sprite.y + 1);
    }
  }

  /** Туман войны: мягкие перекрывающиеся ромбы (без швов между клетками). */
  private drawFog() {
    const battle = this.battle!;
    if (this.fogTiles.length === 0) {
      for (let y = 0; y < battle.height; y++) {
        for (let x = 0; x < battle.width; x++) {
          const pos = this.tileWorld(x, y);
          const img = this.add
            .image(pos.x, pos.y, 'fx-fog')
            .setDepth(500)
            .setVisible(false);
          this.fogTiles.push(img);
        }
      }
    }
    for (let y = 0; y < battle.height; y++) {
      for (let x = 0; x < battle.width; x++) {
        const img = this.fogTiles[y * battle.width + x];
        if (!img) continue;
        const visible = battle.visible[y][x];
        const explored = battle.explored[y][x];
        img.setVisible(!visible);
        img.setAlpha(explored ? 0.62 : 1);
      }
    }
  }

  private diamond(g: Phaser.GameObjects.Graphics, x: number, y: number, scale = 1) {
    const pos = this.tileWorld(x, y);
    const hw = (TILE_W / 2 - 1) * scale;
    const hh = (TILE_H / 2 - 1) * scale;
    g.beginPath();
    g.moveTo(pos.x, pos.y - hh);
    g.lineTo(pos.x + hw, pos.y);
    g.lineTo(pos.x, pos.y + hh);
    g.lineTo(pos.x - hw, pos.y);
    g.closePath();
  }

  private drawOverlay() {
    const battle = this.battle!;
    const g = this.overlay;
    g.clear();
    const selected = unitById(battle, battle.selectedId);
    const mode = useUI.getState().battleMode;
    if (!this.pendingMove) this.pathLabel?.setVisible(false);

    if (selected && selected.alive && battle.phase === 'player') {
      // Достижимые клетки
      if (mode === 'move') {
        const reachable = computeReachable(battle, selected);
        // Заливка одним путём: у соседних клеток нет швов на стыках.
        g.fillStyle(0x49b6ff, 0.08);
        g.beginPath();
        for (const key of reachable.keys()) {
          const x = key % battle.width;
          const y = Math.floor(key / battle.width);
          this.diamond(g, x, y, 0.97);
        }
        g.fillPath();
        // Контур только по внешней границе зоны доступа.
        const has = (x: number, y: number) => reachable.has(y * battle.width + x);
        g.lineStyle(1, 0x7fd4ff, 0.16);
        g.beginPath();
        for (const key of reachable.keys()) {
          const x = key % battle.width;
          const y = Math.floor(key / battle.width);
          const pos = this.tileWorld(x, y);
          const n = { x: pos.x, y: pos.y - TILE_H / 2 };
          const e = { x: pos.x + TILE_W / 2, y: pos.y };
          const so = { x: pos.x, y: pos.y + TILE_H / 2 };
          const w = { x: pos.x - TILE_W / 2, y: pos.y };
          if (!has(x, y - 1)) {
            g.moveTo(n.x, n.y);
            g.lineTo(e.x, e.y);
          }
          if (!has(x + 1, y)) {
            g.moveTo(e.x, e.y);
            g.lineTo(so.x, so.y);
          }
          if (!has(x, y + 1)) {
            g.moveTo(so.x, so.y);
            g.lineTo(w.x, w.y);
          }
          if (!has(x - 1, y)) {
            g.moveTo(w.x, w.y);
            g.lineTo(n.x, n.y);
          }
        }
        g.strokePath();
      }
      // Кольцо выделения
      const pos = this.tileWorld(selected.x, selected.y);
      g.lineStyle(2, 0x7dffc0, 0.9);
      g.strokeEllipse(pos.x, pos.y + 4, TILE_W * 0.72, TILE_H * 0.72);
      g.lineStyle(1, 0x7dffc0, 0.35);
      g.strokeEllipse(pos.x, pos.y + 4, TILE_W * 0.86, TILE_H * 0.86);

      // Предпросмотр пути
      if (this.pendingMove) {
        const path = findPath(battle, { x: selected.x, y: selected.y }, this.pendingMove, selected.tu);
        if (path) {
          g.lineStyle(3, 0x8affc8, 0.85);
          g.beginPath();
          const start = this.tileWorld(selected.x, selected.y);
          g.moveTo(start.x, start.y);
          for (const node of path.path) {
            const p = this.tileWorld(node.x, node.y);
            g.lineTo(p.x, p.y);
          }
          g.strokePath();
          const end = this.tileWorld(this.pendingMove.x, this.pendingMove.y);
          g.fillStyle(0x8affc8, 0.3);
          this.diamond(g, this.pendingMove.x, this.pendingMove.y);
          g.fillPath();
          this.pathLabel
            ?.setText(`${path.cost} TU`)
            .setPosition(end.x, end.y - 28)
            .setVisible(true);
        }
      }
    }

    // Подсветка врагов в режиме стрельбы
    if (mode === 'shoot' && selected && battle.phase === 'player') {
      for (const unit of battle.units) {
        if (!unit.alive || unit.faction !== 'alien') continue;
        if (!battle.visible[unit.y]?.[unit.x]) continue;
        this.diamond(g, unit.x, unit.y);
        g.lineStyle(2, 0xff5a4a, 0.75);
        g.strokePath();
      }
    }

    // Полоски здоровья
    for (const unit of battle.units) {
      if (!unit.alive) continue;
      if (unit.faction === 'alien' && !battle.visible[unit.y]?.[unit.x]) continue;
      const pos = this.tileWorld(unit.x, unit.y);
      const y = pos.y - (unit.faction === 'xcom' ? 76 : 70);
      const w = 22;
      g.fillStyle(0x000000, 0.6);
      g.fillRect(pos.x - w / 2 - 1, y - 1, w + 2, 5);
      const ratio = Math.max(0, unit.hp / unit.maxHp);
      g.fillStyle(unit.faction === 'xcom' ? 0x5ce08a : 0xff5a4a, 0.95);
      g.fillRect(pos.x - w / 2, y, w * ratio, 3);
      // Тонкая полоска очков действий у бойцов X-COM.
      if (unit.faction === 'xcom') {
        g.fillStyle(0x1a2430, 0.7);
        g.fillRect(pos.x - w / 2, y + 4, w, 1.5);
        g.fillStyle(0x7fd4ff, 0.85);
        g.fillRect(pos.x - w / 2, y + 4, w * Math.max(0, unit.tu / unit.maxTu), 1.5);
      }
    }
  }

  private processEvents() {
    const events = useGame.getState().events;
    if (!events.length) return;
    for (const event of events) this.playEvent(event);
    useGame.getState().consumeEvents();
  }

  private playEvent(event: BattleFxEvent) {
    if (!event.to) return;
    const to = this.tileWorld(event.to.x, event.to.y);
    if (event.type === 'shot' && event.from) {
      const from = this.tileWorld(event.from.x, event.from.y);
      const g = this.add.graphics().setDepth(720);
      const color = event.hit ? 0xffe08a : 0x9fd8ff;
      g.lineStyle(2.5, color, 0.95);
      g.lineBetween(from.x, from.y - 26, to.x, to.y - 26);
      g.fillStyle(0xffffff, 0.9);
      g.fillCircle(to.x, to.y - 26, 3);
      this.tweens.add({
        targets: g,
        alpha: 0,
        duration: 320,
        onComplete: () => g.destroy()
      });
      if (event.hit) {
        this.burst(to.x, to.y - 26, 0xffb04a, 10);
        this.cameras.main.shake(90, 0.0022);
      }
    } else if (event.type === 'explosion') {
      this.burst(to.x, to.y - 8, 0xff8a2a, 26);
      this.burst(to.x, to.y - 8, 0xffe08a, 14);
      const flash = this.add.circle(to.x, to.y - 8, 46, 0xffa040, 0.45).setDepth(730);
      this.tweens.add({
        targets: flash,
        scale: 1.7,
        alpha: 0,
        duration: 480,
        onComplete: () => flash.destroy()
      });
      this.cameras.main.shake(220, 0.006);
      this.updateFireVisuals();
    } else if (event.type === 'psi' && event.from) {
      const from = this.tileWorld(event.from.x, event.from.y);
      const ring = this.add.circle(from.x, from.y - 24, 8).setStrokeStyle(2, 0xb07aff, 0.9).setDepth(730);
      this.tweens.add({
        targets: ring,
        scale: 4,
        alpha: 0,
        duration: 700,
        onComplete: () => ring.destroy()
      });
    }
  }

  private burst(x: number, y: number, color: number, count: number) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 20 + Math.random() * 60;
      const particle = this.add
        .image(x, y, 'fx-spark')
        .setTint(color)
        .setDepth(725)
        .setScale(0.7 + Math.random() * 0.7);
      this.tweens.add({
        targets: particle,
        x: x + Math.cos(angle) * speed,
        y: y + Math.sin(angle) * speed * 0.6,
        alpha: 0,
        scale: 0.2,
        duration: 320 + Math.random() * 320,
        onComplete: () => particle.destroy()
      });
    }
  }

  private spawnSmoke(x: number, y: number) {
    const pos = this.tileWorld(x, y);
    for (let i = 0; i < 4; i++) {
      const img = this.add
        .image(pos.x + (Math.random() - 0.5) * 20, pos.y - Math.random() * 10, 'fx-smoke')
        .setOrigin(0.5, 1)
        .setDepth((x + y) * 10 + 4)
        .setAlpha(0.6)
        .setScale(0.7 + Math.random() * 0.5);
      this.tweens.add({
        targets: img,
        y: img.y - 30,
        alpha: 0,
        duration: 1400,
        onComplete: () => img.destroy()
      });
    }
  }

  /** Ход пришельцев ведёт стор через таймеры — сцена лишь следит за фазой. */
  private updateAlienLoop() {
    if (this.alienTimer) {
      this.alienTimer.remove();
      this.alienTimer = null;
    }
  }
}
