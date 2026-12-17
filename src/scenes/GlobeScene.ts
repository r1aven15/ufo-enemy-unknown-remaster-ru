import Phaser from 'phaser';
import { buildEarthMask } from '../game/textures';
import { useGame } from '../store/gameStore';
import { useUI } from '../store/uiStore';

const SIZE = 256;
const R = 112;
const CX = SIZE / 2;
const CY = SIZE / 2;

/**
 * Геоскейп: вращающийся глобус Земли, отрисованный процедурно
 * (попиксельная сфера + цикл дня и ночи), маркеры базы и НЛО.
 */
export class GlobeScene extends Phaser.Scene {
  private mask!: Uint8Array;
  private tex!: Phaser.Textures.CanvasTexture;
  private img!: ImageData;
  private normals!: Float32Array;
  private pixelIdx!: Int32Array;
  private sunTable!: Float32Array;
  private lastSunLon = 999;

  private rotation = 30;
  private tilt = 22 * (Math.PI / 180);
  private dragging = false;
  private dragMoved = false;
  private lastPointer = { x: 0, y: 0 };
  private markerG!: Phaser.GameObjects.Graphics;
  private labels: Phaser.GameObjects.Text[] = [];
  private globe!: Phaser.GameObjects.Image;
  private redrawAcc = 0;
  private unsub?: () => void;

  constructor() {
    super('Globe');
  }

  create() {
    // Сцена может перезапускаться — очищаем прошлые ресурсы.
    this.labels = [];
    this.dragging = false;
    if (this.textures.exists('globe-tex')) this.textures.remove('globe-tex');
    if (this.textures.exists('globe-glow')) this.textures.remove('globe-glow');
    this.mask = buildEarthMask();
    const tex = this.textures.createCanvas('globe-tex', SIZE, SIZE);
    if (!tex) return;
    this.tex = tex;
    const ctx = this.tex.getContext();
    this.img = ctx.createImageData(SIZE, SIZE);
    this.sunTable = new Float32Array(360 * 180);

    // Предрасчёт нормалей для всех пикселей внутри диска.
    const normals: number[] = [];
    const idx: number[] = [];
    for (let py = 0; py < SIZE; py++) {
      for (let px = 0; px < SIZE; px++) {
        const nx = (px - CX) / R;
        const ny = -(py - CY) / R;
        const r2 = nx * nx + ny * ny;
        if (r2 > 1) continue;
        const nz = Math.sqrt(1 - r2);
        normals.push(nx, ny, nz);
        idx.push((py * SIZE + px) * 4);
      }
    }
    this.normals = new Float32Array(normals);
    this.pixelIdx = new Int32Array(idx);

    this.addStarfield();

    // Ореол атмосферы
    const glow = this.textures.createCanvas('globe-glow', SIZE, SIZE);
    if (glow) {
      const gctx = glow.getContext();
      const grad = gctx.createRadialGradient(CX, CY, R * 0.85, CX, CY, R * 1.16);
      grad.addColorStop(0, 'rgba(90,190,255,0.30)');
      grad.addColorStop(0.6, 'rgba(60,140,220,0.12)');
      grad.addColorStop(1, 'rgba(20,60,120,0)');
      gctx.fillStyle = grad;
      gctx.fillRect(0, 0, SIZE, SIZE);
      glow.refresh();
    }

    this.globe = this.add.image(CX, CY, 'globe-tex').setScrollFactor(0);
    this.add.image(CX, CY, 'globe-glow').setScrollFactor(0).setDepth(2);
    this.markerG = this.add.graphics().setDepth(3);

    this.cameras.main.setBackgroundColor('#04080c');
    this.scale.on('resize', this.layout, this);
    this.layout();

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      this.dragging = true;
      this.dragMoved = false;
      this.lastPointer = { x: p.x, y: p.y };
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!this.dragging || !p.isDown) return;
      const dx = p.x - this.lastPointer.x;
      const dy = p.y - this.lastPointer.y;
      if (Math.abs(dx) + Math.abs(dy) > 3) this.dragMoved = true;
      this.rotation += dx * 0.35;
      this.tilt = Phaser.Math.Clamp(this.tilt - dy * 0.004, -0.8, 0.8);
      this.lastPointer = { x: p.x, y: p.y };
    });
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      this.dragging = false;
      if (!this.dragMoved) this.handleTap(p.x, p.y);
    });

    this.unsub = useGame.subscribe(() => this.layout());
    this.events.once('shutdown', () => this.unsub?.());
    this.redraw();
  }

  private addStarfield() {
    const g = this.add.graphics().setDepth(0);
    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (let i = 0; i < 220; i++) {
      const x = rand() * 2048;
      const y = rand() * 1200;
      const a = 0.15 + rand() * 0.65;
      g.fillStyle(0xffffff, a);
      const s = rand() > 0.93 ? 2 : 1;
      g.fillRect(x, y, s, s);
    }
  }

  private layout() {
    const { width, height } = this.scale;
    const scale = Math.min(width / 620, height / 520);
    const s = Phaser.Math.Clamp(scale, 0.55, 2.1);
    this.globe.setScale(s).setPosition(width * 0.5, height * 0.47);
    const glow = this.children.getByName('glowimg');
    if (glow) (glow as Phaser.GameObjects.Image).setScale(s);
    this.children.list
      .filter((c) => c instanceof Phaser.GameObjects.Image && (c as Phaser.GameObjects.Image).texture.key === 'globe-glow')
      .forEach((c) => (c as Phaser.GameObjects.Image).setScale(s).setPosition(width * 0.5, height * 0.47));
    this.markerG.setPosition(width * 0.5, height * 0.47);
    this.globeScale = s;
  }

  private globeScale = 1;

  update(_time: number, delta: number) {
    if (!this.dragging) this.rotation += delta * 0.0045;
    this.redrawAcc += delta;
    if (this.redrawAcc > 45) {
      this.redrawAcc = 0;
      this.redraw();
    }
    this.drawMarkers();
  }

  /** Отрисовка сферы: попиксельное освещение + маска суши. */
  private redraw() {
    if (!this.tex || !this.img) return;
    const ctx = this.tex.getContext();
    const data = this.img.data;
    const cosT = Math.cos(this.tilt);
    const sinT = Math.sin(this.tilt);
    const rotRad = (this.rotation * Math.PI) / 180;
    const cosR = Math.cos(rotRad);
    const sinR = Math.sin(rotRad);

    const geo = useGame.getState().geo;
    const hours = ((geo.time / 3_600_000) % 24 + 24) % 24;
    const sunLon = (hours / 24) * 360 - 180;
    if (Math.abs(sunLon - this.lastSunLon) > 0.5) {
      this.lastSunLon = sunLon;
      for (let lat = 0; lat < 180; lat++) {
        const latRad = ((90 - lat) * Math.PI) / 180;
        for (let lon = 0; lon < 360; lon++) {
          const lonRad = ((lon - 180) * Math.PI) / 180;
          const d = (lonRad - (sunLon * Math.PI) / 180);
          this.sunTable[lat * 360 + lon] = Math.cos(latRad) * Math.cos(d) * 0.95 + Math.sin(latRad) * 0.15;
        }
      }
    }

    for (let i = 0; i < this.pixelIdx.length; i++) {
      const o = i * 3;
      const nx = this.normals[o];
      const ny = this.normals[o + 1];
      const nz = this.normals[o + 2];

      // Обратное преобразование наклона и вращения
      const wy = ny * cosT + nz * sinT;
      const wz = -ny * sinT + nz * cosT;
      const wx = nx;
      const lonEff = Math.atan2(wx, wz);
      const lat = Math.asin(Phaser.Math.Clamp(wy, -1, 1));
      let lon = lonEff - rotRad;
      lon = ((lon % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);

      const latIdx = Math.min(179, Math.max(0, Math.floor(((Math.PI / 2 - lat) / Math.PI) * 180)));
      // Маска суши хранится как lon + 180 (0..360) — не забываем смещение.
      const lonDeg = ((lon * 180) / Math.PI + 180) % 360;
      const lonIdx = Math.min(359, Math.max(0, Math.floor(lonDeg)));
      const land = this.mask[latIdx * 360 + lonIdx];
      const light = this.sunTable[latIdx * 360 + lonIdx];

      let r: number;
      let g: number;
      let b: number;
      if (land) {
        r = 104;
        g = 142;
        b = 74;
        if (latIdx > 128) {
          r = 210;
          g = 220;
          b = 230;
        } else if (latIdx < 30 && latIdx > 12 && light > 0.2) {
          r = 120;
          g = 140;
          b = 110;
        }
      } else {
        r = 18;
        g = 58;
        b = 104;
      }

      // День/ночь: днём полная яркость, ночью — подсвеченная «атмосферой» тень.
      const day = Phaser.Math.Clamp(light * 1.2 + 0.18, 0, 1);
      const bright = 0.34 + 0.82 * day;
      r = Math.min(255, r * bright);
      g = Math.min(255, g * bright);
      b = Math.min(255, b * (bright + 0.06));
      if (!land && light > 0.93) {
        r += 14;
        g += 20;
        b += 28;
      }
      // Атмосферная кайма
      const rim = Math.pow(1 - nz, 3.2);
      r = r * (1 - rim) + 96 * rim;
      g = g * (1 - rim) + 186 * rim;
      b = b * (1 - rim) + 236 * rim;

      const p = this.pixelIdx[i];
      data[p] = r;
      data[p + 1] = g;
      data[p + 2] = b;
      data[p + 3] = 255;
    }
    ctx.putImageData(this.img, 0, 0);
    this.tex.refresh();
  }

  /** Проекция широты/долготы на экран. */
  private project(lat: number, lon: number): { x: number; y: number; visible: boolean } {
    const latRad = (lat * Math.PI) / 180;
    const lonRad = ((lon + this.rotation) * Math.PI) / 180;
    const x3 = Math.cos(latRad) * Math.sin(lonRad);
    const y3 = Math.sin(latRad);
    const z3 = Math.cos(latRad) * Math.cos(lonRad);
    const cosT = Math.cos(this.tilt);
    const sinT = Math.sin(this.tilt);
    const sy = y3 * cosT - z3 * sinT;
    const sz = y3 * sinT + z3 * cosT;
    const r = R * this.globeScale;
    return {
      x: x3 * r,
      y: -sy * r,
      visible: sz > 0.08
    };
  }

  private drawMarkers() {
    const g = this.markerG;
    g.clear();
    const geo = useGame.getState().geo;
    const selected = useUI.getState().selectedUfoId;
    const t = this.time.now / 1000;

    // База
    const base = this.project(geo.base.lat, geo.base.lon);
    if (base.visible) {
      g.fillStyle(0x66e0a0, 1);
      g.fillTriangle(base.x, base.y - 9, base.x - 7, base.y + 6, base.x + 7, base.y + 6);
      g.lineStyle(2, 0x0c2a1c, 1);
      g.strokeTriangle(base.x, base.y - 9, base.x - 7, base.y + 6, base.x + 7, base.y + 6);
      g.lineStyle(1, 0x66e0a0, 0.35);
      g.strokeCircle(base.x, base.y, 18 + Math.sin(t * 2) * 3);
    }

    // НЛО
    for (const ufo of geo.contacts) {
      if (ufo.shotDown) continue;
      const p = this.project(ufo.lat, ufo.lon);
      if (!p.visible) continue;
      const isSel = selected === ufo.id;
      const color = ufo.detected ? 0xff5a4a : 0xffa04a;
      g.fillStyle(color, ufo.detected ? 1 : 0.45);
      g.fillCircle(p.x, p.y, isSel ? 6 : 4);
      g.lineStyle(1.5, 0x2a0b08, 0.9);
      g.strokeCircle(p.x, p.y, isSel ? 6 : 4);
      if (isSel) {
        g.lineStyle(1.5, 0xffd0a0, 0.85);
        g.strokeCircle(p.x, p.y, 11 + Math.sin(t * 4) * 2);
      }
      if (ufo.detected) {
        g.lineStyle(1, color, 0.25);
        g.strokeCircle(p.x, p.y, 16);
      }
    }

    // Захваченные НЛО (сбитые) — маленькие крестики
    for (const ufo of geo.contacts) {
      if (!ufo.shotDown) continue;
      const p = this.project(ufo.lat, ufo.lon);
      if (!p.visible) continue;
      g.lineStyle(2, 0xffd060, 0.8);
      g.lineBetween(p.x - 4, p.y - 4, p.x + 4, p.y + 4);
      g.lineBetween(p.x + 4, p.y - 4, p.x - 4, p.y + 4);
    }

    this.updateLabels(geo);
  }

  private updateLabels(geo: ReturnType<typeof useGame.getState>['geo']) {
    const needed: Array<{ key: string; text: string; lat: number; lon: number; color: string }> = [
      { key: 'base', text: geo.base.name, lat: geo.base.lat, lon: geo.base.lon, color: '#9ff0c0' }
    ];
    for (const ufo of geo.contacts) {
      if (!ufo.detected || ufo.shotDown) continue;
      needed.push({
        key: ufo.id,
        text: ufo.size === 'small' ? 'НЛО-1' : ufo.size === 'medium' ? 'НЛО-2' : 'НЛО-3',
        lat: ufo.lat,
        lon: ufo.lon,
        color: '#ffb0a0'
      });
    }
    while (this.labels.length < needed.length) {
      this.labels.push(
        this.add
          .text(0, 0, '', {
            fontFamily: 'monospace',
            fontSize: '11px',
            color: '#ffffff'
          })
          .setDepth(4)
          .setScrollFactor(0)
      );
    }
    this.labels.forEach((label, i) => {
      const item = needed[i];
      if (!item) {
        label.setVisible(false);
        return;
      }
      const p = this.project(item.lat, item.lon);
      label.setVisible(p.visible);
      if (!p.visible) return;
      label.setText(item.text).setColor(item.color);
      label.setPosition(p.x + 9, p.y - 16);
    });
  }

  private handleTap(sx: number, sy: number) {
    const { width, height } = this.scale;
    const ox = width * 0.5;
    const oy = height * 0.47;
    const geo = useGame.getState().geo;
    let best: { id: string; dist: number } | null = null;
    for (const ufo of geo.contacts) {
      if (ufo.shotDown) continue;
      const p = this.project(ufo.lat, ufo.lon);
      if (!p.visible) continue;
      const d = Math.hypot(sx - (ox + p.x), sy - (oy + p.y));
      if (d < 26 && (!best || d < best.dist)) best = { id: ufo.id, dist: d };
    }
    if (best) {
      useUI.getState().setSelectedUfo(best.id);
      useGame.getState().setPanel(null);
      const ufo = geo.contacts.find((c) => c.id === best!.id);
      if (ufo) useGame.getState().pushToast(`Цель захвачена: НЛО (${ufo.size}). Выберите действие.`, 'info');
      return;
    }
    useUI.getState().setSelectedUfo(null);
  }
}
