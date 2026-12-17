import Phaser from 'phaser';
import { TILE_H, TILE_W } from './iso';

type Ctx = CanvasRenderingContext2D;

/** Создаёт canvas-текстуру и рисует её содержимое (повторный вызов игнорируется). */
function makeTexture(
  scene: Phaser.Scene,
  key: string,
  width: number,
  height: number,
  draw: (ctx: Ctx) => void
) {
  if (scene.textures.exists(key)) return;
  const canvasTexture = scene.textures.createCanvas(key, width, height);
  if (!canvasTexture) return;
  const ctx = canvasTexture.getContext();
  ctx.clearRect(0, 0, width, height);
  draw(ctx);
  canvasTexture.refresh();
}

/** Детерминированный ПСЧ: текстуры одинаковы при каждом запуске. */
function rng(seed: number): () => number {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function parseHex(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const v = parseInt(full, 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

/** Осветление (amt > 0) или затемнение (amt < 0) цвета, amt в диапазоне −100..100. */
function shade(hex: string, amt: number): string {
  const [r, g, b] = parseHex(hex);
  const k = amt / 100;
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(k >= 0 ? c + (255 - c) * k : c * (1 + k))));
  return `rgb(${f(r)},${f(g)},${f(b)})`;
}

function alpha(hex: string, a: number): string {
  const [r, g, b] = parseHex(hex);
  return `rgba(${r},${g},${b},${a})`;
}

/** Ромб тайла, вписанный в canvas TILE_W × TILE_H. */
function tilePath(ctx: Ctx, inset = 0) {
  const hw = TILE_W / 2 - inset;
  const hh = TILE_H / 2 - inset / 2;
  ctx.beginPath();
  ctx.moveTo(TILE_W / 2, TILE_H / 2 - hh);
  ctx.lineTo(TILE_W / 2 + hw, TILE_H / 2);
  ctx.lineTo(TILE_W / 2, TILE_H / 2 + hh);
  ctx.lineTo(TILE_W / 2 - hw, TILE_H / 2);
  ctx.closePath();
}

function rrect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

/* ------------------------------------------------------------------ */
/*  Земля                                                              */
/* ------------------------------------------------------------------ */

type GroundKind = 'grass' | 'dirt' | 'road' | 'floor';

const GROUND: Record<GroundKind, { base: string; seed: number }> = {
  grass: { base: '#37502c', seed: 11 },
  dirt: { base: '#4b3a26', seed: 23 },
  road: { base: '#3b3c40', seed: 37 },
  floor: { base: '#414d55', seed: 51 }
};

function groundTile(scene: Phaser.Scene, key: string, kind: GroundKind, variant: number) {
  const { base, seed } = GROUND[kind];
  makeTexture(scene, key, TILE_W, TILE_H, (ctx) => {
    const r = rng(seed + variant * 977);
    const grad = ctx.createLinearGradient(0, 0, 0, TILE_H);
    grad.addColorStop(0, shade(base, 13));
    grad.addColorStop(0.6, base);
    grad.addColorStop(1, shade(base, -18));

    ctx.save();
    tilePath(ctx);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.clip();

    /** Случайная точка внутри ромба. */
    const point = (): [number, number] => {
      const x = r() * TILE_W;
      const spread = Math.min(x, TILE_W - x) / (TILE_W / 2);
      const y = TILE_H / 2 + (r() - 0.5) * TILE_H * spread;
      return [x, y];
    };

    if (kind === 'grass') {
      for (let i = 0; i < 46; i++) {
        const [x, y] = point();
        ctx.fillStyle = alpha(r() > 0.5 ? shade(base, 20) : shade(base, -16), 0.55);
        ctx.fillRect(x, y, 2, 1);
      }
      for (let i = 0; i < 26; i++) {
        const [x, y] = point();
        ctx.strokeStyle = alpha(shade(base, 30), 0.65);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + (r() - 0.5) * 2, y - 2 - r() * 2.5);
        ctx.stroke();
      }
      for (let i = 0; i < 3; i++) {
        const [x, y] = point();
        ctx.fillStyle = i % 2 ? '#e6d98b' : '#dce8f2';
        ctx.fillRect(x, y, 1, 1);
      }
    } else if (kind === 'dirt') {
      for (let i = 0; i < 34; i++) {
        const [x, y] = point();
        ctx.fillStyle = alpha(r() > 0.5 ? shade(base, 16) : shade(base, -20), 0.5);
        ctx.fillRect(x, y, 2, 1);
      }
      for (let i = 0; i < 8; i++) {
        const [x, y] = point();
        const rad = 1 + r() * 2.2;
        ctx.fillStyle = shade('#7d6b53', -12 + r() * 26);
        ctx.beginPath();
        ctx.ellipse(x, y, rad, rad * 0.62, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = alpha('#cdb999', 0.55);
        ctx.fillRect(x - rad * 0.4, y - rad * 0.4, 1, 1);
      }
      ctx.strokeStyle = alpha('#221809', 0.4);
      ctx.lineWidth = 1;
      for (let i = 0; i < 2; i++) {
        let [x, y] = point();
        ctx.beginPath();
        ctx.moveTo(x, y);
        for (let k = 0; k < 3; k++) {
          x += (r() - 0.5) * 12;
          y += (r() - 0.5) * 5;
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    } else if (kind === 'road') {
      for (let i = 0; i < 70; i++) {
        const [x, y] = point();
        ctx.fillStyle = alpha(r() > 0.5 ? '#5a5c60' : '#242528', 0.45);
        ctx.fillRect(x, y, 1, 1);
      }
      // следы шин вдоль оси X изометрии
      ctx.strokeStyle = alpha('#1a1b1d', 0.35);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(TILE_W / 2 - 24, TILE_H / 2 - 4);
      ctx.lineTo(TILE_W / 2 + 8, TILE_H / 2 + 12);
      ctx.moveTo(TILE_W / 2 - 8, TILE_H / 2 - 12);
      ctx.lineTo(TILE_W / 2 + 24, TILE_H / 2 + 4);
      ctx.stroke();
      // прерывистая осевая разметка
      ctx.strokeStyle = alpha('#d8c88b', 0.45);
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 7]);
      ctx.beginPath();
      ctx.moveTo(TILE_W / 2 - 16, TILE_H / 2 - 8);
      ctx.lineTo(TILE_W / 2 + 16, TILE_H / 2 + 8);
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      // Металлические плиты НЛО
      const plate = ctx.createLinearGradient(0, 0, TILE_W, TILE_H);
      plate.addColorStop(0, alpha('#8fb0c4', 0.16));
      plate.addColorStop(0.5, alpha('#0d1a22', 0.05));
      plate.addColorStop(1, alpha('#0a141a', 0.35));
      ctx.fillStyle = plate;
      ctx.fillRect(0, 0, TILE_W, TILE_H);
      ctx.strokeStyle = alpha('#0a1218', 0.65);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, TILE_H / 2);
      ctx.lineTo(TILE_W / 2, TILE_H);
      ctx.moveTo(TILE_W, TILE_H / 2);
      ctx.lineTo(TILE_W / 2, TILE_H);
      ctx.moveTo(TILE_W / 2, 0);
      ctx.lineTo(TILE_W / 2, TILE_H);
      ctx.stroke();
      for (const [x, y] of [
        [10, 12],
        [54, 12],
        [32, 4],
        [32, 28]
      ]) {
        ctx.fillStyle = alpha('#0b1116', 0.7);
        ctx.beginPath();
        ctx.arc(x, y, 1.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = alpha('#b9d6e4', 0.5);
        ctx.fillRect(x - 1, y - 1, 1, 1);
      }
      ctx.strokeStyle = alpha('#6fe3b0', 0.22);
      ctx.beginPath();
      ctx.moveTo(7, TILE_H / 2 + 1);
      ctx.lineTo(TILE_W / 2, TILE_H / 2 - 7);
      ctx.stroke();
    }

    // объём: затемнение сверху, подсветка снизу
    const depth = ctx.createLinearGradient(0, 0, 0, TILE_H);
    depth.addColorStop(0, 'rgba(0,0,0,0.11)');
    depth.addColorStop(0.55, 'rgba(0,0,0,0)');
    depth.addColorStop(1, 'rgba(255,255,255,0.035)');
    ctx.fillStyle = depth;
    ctx.fillRect(0, 0, TILE_W, TILE_H);
    ctx.restore();

    tilePath(ctx);
    ctx.strokeStyle = alpha('#000000', 0.07);
    ctx.lineWidth = 1;
    ctx.stroke();
  });
}

/* ------------------------------------------------------------------ */
/*  Объекты окружения                                                  */
/* ------------------------------------------------------------------ */

function drawTree(scene: Phaser.Scene, key: string, seed: number, tall = false) {
  const w = 92;
  const h = 138;
  makeTexture(scene, key, w, h, (ctx) => {
    const r = rng(seed);
    const cx = w / 2;
    const baseY = h - 4;
    const crownY = tall ? 56 : 64;
    const crownR = tall ? 30 : 36;

    // корни
    ctx.fillStyle = '#26190f';
    ctx.beginPath();
    ctx.moveTo(cx - 13, baseY);
    ctx.lineTo(cx + 13, baseY);
    ctx.lineTo(cx + 6, baseY - 12);
    ctx.lineTo(cx - 6, baseY - 12);
    ctx.closePath();
    ctx.fill();

    // ствол с корой
    const trunkTop = crownY + crownR * 0.35;
    const trunk = ctx.createLinearGradient(cx - 8, 0, cx + 8, 0);
    trunk.addColorStop(0, '#3a2716');
    trunk.addColorStop(0.4, '#6b4a2b');
    trunk.addColorStop(1, '#2c1c0d');
    ctx.fillStyle = trunk;
    ctx.beginPath();
    ctx.moveTo(cx - 8, baseY - 10);
    ctx.lineTo(cx + 8, baseY - 10);
    ctx.lineTo(cx + 5, trunkTop);
    ctx.lineTo(cx - 5, trunkTop);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = alpha('#170e05', 0.55);
    ctx.lineWidth = 1;
    for (let i = 0; i < 7; i++) {
      const y = trunkTop + 6 + i * 7;
      if (y > baseY - 14) break;
      ctx.beginPath();
      ctx.moveTo(cx - 5, y);
      ctx.lineTo(cx + 4, y + 1);
      ctx.stroke();
    }
    // ветви
    ctx.strokeStyle = '#4a321d';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx, trunkTop + 14);
    ctx.lineTo(cx - 17, trunkTop - 4);
    ctx.moveTo(cx, trunkTop + 20);
    ctx.lineTo(cx + 16, trunkTop + 2);
    ctx.stroke();

    // крона: плотный купол из пятен, от тёмного низа к светлому верху
    const layers: Array<[number, number, number, string]> = [];
    const palette = ['#12280c', '#1a3611', '#22461a', '#2b5620', '#376b28'];
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      const rad = crownR * (0.35 + r() * 0.6);
      const x = cx + Math.cos(a) * rad * (tall ? 0.8 : 1.05);
      const y = crownY + Math.sin(a) * rad * 0.8;
      const level = Math.max(0, Math.min(4, Math.round((1 - (y - (crownY - crownR)) / (crownR * 2)) * 4)));
      layers.push([x, y, 9 + r() * 8, palette[level]]);
    }
    layers.sort((a, b) => a[1] - b[1]);
    for (const [x, y, rad, color] of layers) {
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
    }
    // листва: мелкие точки
    for (let i = 0; i < 130; i++) {
      const a = r() * Math.PI * 2;
      const rad = crownR * 0.95 * Math.sqrt(r());
      const x = cx + Math.cos(a) * rad * (tall ? 0.82 : 1.05);
      const y = crownY + Math.sin(a) * rad * 0.8;
      ctx.fillStyle = alpha(r() > 0.5 ? '#5da341' : '#2f5c24', 0.55);
      ctx.fillRect(x, y, 1.6, 1.6);
    }
    // свет сверху-слева (только по уже нарисованной кроне, без ореола)
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    const rim = ctx.createRadialGradient(cx - 12, crownY - crownR * 0.6, 2, cx - 12, crownY - crownR * 0.6, crownR * 1.1);
    rim.addColorStop(0, 'rgba(176,232,146,0.30)');
    rim.addColorStop(1, 'rgba(176,232,146,0)');
    ctx.fillStyle = rim;
    ctx.beginPath();
    ctx.arc(cx - 12, crownY - crownR * 0.6, crownR * 1.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // тень под кроной
    ctx.fillStyle = alpha('#000000', 0.22);
    ctx.beginPath();
    ctx.ellipse(cx, baseY - 6, 20, 6, 0, 0, Math.PI * 2);
    ctx.fill();
  });
}

/** Изометрический куб: верхняя грань + две боковые. */
function isoBox(
  ctx: Ctx,
  cx: number,
  topY: number,
  hw: number,
  hh: number,
  height: number,
  top: string,
  left: string,
  right: string
) {
  ctx.fillStyle = left;
  ctx.beginPath();
  ctx.moveTo(cx - hw, topY);
  ctx.lineTo(cx, topY + hh);
  ctx.lineTo(cx, topY + hh + height);
  ctx.lineTo(cx - hw, topY + height);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = right;
  ctx.beginPath();
  ctx.moveTo(cx + hw, topY);
  ctx.lineTo(cx, topY + hh);
  ctx.lineTo(cx, topY + hh + height);
  ctx.lineTo(cx + hw, topY + height);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = top;
  ctx.beginPath();
  ctx.moveTo(cx, topY - hh);
  ctx.lineTo(cx + hw, topY);
  ctx.lineTo(cx, topY + hh);
  ctx.lineTo(cx - hw, topY);
  ctx.closePath();
  ctx.fill();
}

function drawWall(scene: Phaser.Scene) {
  makeTexture(scene, 'obj-wall', TILE_W, 76, (ctx) => {
    const cx = TILE_W / 2;
    const topY = 18;
    const hh = 16;
    const height = 36;
    isoBox(ctx, cx, topY, cx, hh, height, '#8d9088', '#61645e', '#454842');
    // верхняя грань: блик
    ctx.strokeStyle = alpha('#d9dcd2', 0.5);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(4, topY + 1);
    ctx.lineTo(cx, topY - hh + 2);
    ctx.lineTo(TILE_W - 4, topY + 1);
    ctx.stroke();
    // швы панелей на боковых гранях
    ctx.strokeStyle = alpha('#22251f', 0.55);
    for (const t of [0.42, 0.74]) {
      const dy = height * t;
      ctx.beginPath();
      ctx.moveTo(0, topY + dy);
      ctx.lineTo(cx, topY + hh + dy);
      ctx.lineTo(TILE_W, topY + dy);
      ctx.stroke();
    }
    // грязь внизу
    const grime = ctx.createLinearGradient(0, topY + height * 0.5, 0, topY + hh + height);
    grime.addColorStop(0, 'rgba(0,0,0,0)');
    grime.addColorStop(1, 'rgba(0,0,0,0.35)');
    ctx.fillStyle = grime;
    ctx.beginPath();
    ctx.moveTo(0, topY);
    ctx.lineTo(cx, topY + hh);
    ctx.lineTo(cx, topY + hh + height);
    ctx.lineTo(0, topY + height);
    ctx.closePath();
    ctx.moveTo(TILE_W, topY);
    ctx.lineTo(cx, topY + hh);
    ctx.lineTo(cx, topY + hh + height);
    ctx.lineTo(TILE_W, topY + height);
    ctx.closePath();
    ctx.fill();
    // заклёпки
    for (const [x, y] of [
      [6, topY + 8],
      [26, topY + 26],
      [58, topY + 8],
      [38, topY + 26]
    ]) {
      ctx.fillStyle = alpha('#2b2e28', 0.6);
      ctx.beginPath();
      ctx.arc(x, y, 1.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = alpha('#cfd3c8', 0.35);
      ctx.fillRect(x - 1, y - 1, 1, 1);
    }
    // центральное ребро
    ctx.strokeStyle = alpha('#000000', 0.35);
    ctx.beginPath();
    ctx.moveTo(cx, topY + hh);
    ctx.lineTo(cx, topY + hh + height);
    ctx.stroke();
  });
}

function drawUfoHull(scene: Phaser.Scene) {
  makeTexture(scene, 'obj-ufo_hull', TILE_W, 76, (ctx) => {
    const cx = TILE_W / 2;
    const topY = 18;
    const hh = 16;
    const height = 36;
    isoBox(ctx, cx, topY, cx, hh, height, '#b9c9d6', '#4a5a67', '#2c3945');
    // металлический блик на верхней грани
    const sheen = ctx.createLinearGradient(0, topY - hh, TILE_W, topY + hh);
    sheen.addColorStop(0, 'rgba(255,255,255,0.35)');
    sheen.addColorStop(0.5, 'rgba(255,255,255,0.02)');
    sheen.addColorStop(1, 'rgba(255,255,255,0.18)');
    ctx.fillStyle = sheen;
    ctx.beginPath();
    ctx.moveTo(cx, topY - hh);
    ctx.lineTo(TILE_W, topY);
    ctx.lineTo(cx, topY + hh);
    ctx.lineTo(0, topY);
    ctx.closePath();
    ctx.fill();
    // светящиеся полосы
    ctx.strokeStyle = alpha('#7dffc0', 0.8);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(6, topY + 6);
    ctx.lineTo(cx, topY + 1);
    ctx.lineTo(TILE_W - 6, topY + 6);
    ctx.stroke();
    ctx.strokeStyle = alpha('#7dffc0', 0.28);
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(8, topY + 7);
    ctx.lineTo(cx, topY + 2.5);
    ctx.lineTo(TILE_W - 8, topY + 7);
    ctx.stroke();
    // сегменты обшивки
    ctx.strokeStyle = alpha('#0e1a20', 0.55);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx, topY + hh);
    ctx.lineTo(cx, topY + hh + height);
    ctx.moveTo(0, topY + 14);
    ctx.lineTo(cx, topY + hh + 14);
    ctx.moveTo(TILE_W, topY + 14);
    ctx.lineTo(cx, topY + hh + 14);
    ctx.stroke();
    // заклёпки
    for (const [x, y] of [
      [10, topY + 12],
      [54, topY + 12],
      [32, topY + 30]
    ]) {
      ctx.fillStyle = alpha('#dff6ff', 0.4);
      ctx.beginPath();
      ctx.arc(x, y, 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

function drawCrate(scene: Phaser.Scene) {
  makeTexture(scene, 'obj-crate', 64, 58, (ctx) => {
    isoBox(ctx, 32, 20, 20, 10, 22, '#a87c45', '#7d5a30', '#5d421f');
    // доски
    ctx.strokeStyle = alpha('#3d2a13', 0.6);
    ctx.lineWidth = 1;
    for (const t of [0.35, 0.7]) {
      ctx.beginPath();
      ctx.moveTo(12, 20 + 22 * t);
      ctx.lineTo(32, 30 + 22 * t);
      ctx.lineTo(52, 20 + 22 * t);
      ctx.stroke();
    }
    // металлические уголки
    ctx.strokeStyle = '#8e9aa2';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(12, 20);
    ctx.lineTo(32, 30);
    ctx.moveTo(32, 30);
    ctx.lineTo(32, 52);
    ctx.stroke();
    // маркировка
    ctx.fillStyle = alpha('#e8d7a8', 0.55);
    ctx.fillRect(30, 34, 6, 3);
    ctx.fillRect(31, 39, 4, 1);
  });
}

function drawRock(scene: Phaser.Scene) {
  makeTexture(scene, 'obj-rock', 64, 50, (ctx) => {
    ctx.fillStyle = alpha('#000000', 0.3);
    ctx.beginPath();
    ctx.ellipse(32, 44, 18, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#5c5a55';
    ctx.beginPath();
    ctx.moveTo(10, 42);
    ctx.lineTo(16, 24);
    ctx.lineTo(30, 12);
    ctx.lineTo(46, 18);
    ctx.lineTo(54, 34);
    ctx.lineTo(46, 44);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#7e7b74';
    ctx.beginPath();
    ctx.moveTo(16, 24);
    ctx.lineTo(30, 12);
    ctx.lineTo(38, 24);
    ctx.lineTo(22, 32);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#a8a49b';
    ctx.beginPath();
    ctx.moveTo(30, 12);
    ctx.lineTo(38, 24);
    ctx.lineTo(33, 27);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = alpha('#2c2a27', 0.45);
    ctx.beginPath();
    ctx.moveTo(38, 24);
    ctx.lineTo(54, 34);
    ctx.lineTo(46, 44);
    ctx.lineTo(33, 27);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = alpha('#24221f', 0.5);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(26, 18);
    ctx.lineTo(30, 26);
    ctx.lineTo(27, 34);
    ctx.stroke();
  });
}

function drawBush(scene: Phaser.Scene) {
  makeTexture(scene, 'obj-bush', 64, 40, (ctx) => {
    ctx.fillStyle = alpha('#000000', 0.28);
    ctx.beginPath();
    ctx.ellipse(32, 34, 17, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    const blobs: Array<[number, number, number, string]> = [
      [24, 26, 11, '#22461c'],
      [40, 26, 12, '#1d3d18'],
      [32, 18, 11, '#2b5622'],
      [28, 30, 9, '#2f5d26']
    ];
    for (const [x, y, rad, color] of blobs) {
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
    }
    for (let i = 0; i < 26; i++) {
      const a = i * 1.7;
      ctx.fillStyle = alpha('#6aa84a', 0.5);
      ctx.fillRect(32 + Math.cos(a) * 12, 22 + Math.sin(a) * 8, 2, 2);
    }
    ctx.fillStyle = alpha('#c9483c', 0.8);
    ctx.fillRect(26, 26, 2, 2);
    ctx.fillRect(38, 22, 2, 2);
  });
}


/* ------------------------------------------------------------------ */
/*  Юниты                                                              */
/* ------------------------------------------------------------------ */

export interface SoldierPalette {
  cloth: string;
  clothDark: string;
  plate: string;
  plateLight: string;
  trim: string;
  visor: string;
}

/** Палитры по классу брони: без брони, кевлар, личная броня. */
export const SOLDIER_PALETTES: Record<'none' | 'kevlar' | 'personal', SoldierPalette> = {
  none: {
    cloth: '#2f3d33',
    clothDark: '#1c2620',
    plate: '#3f5347',
    plateLight: '#5d7a68',
    trim: '#93a89a',
    visor: '#7dffc0'
  },
  kevlar: {
    cloth: '#233340',
    clothDark: '#16212a',
    plate: '#3d5d76',
    plateLight: '#6d94b4',
    trim: '#a9c9e2',
    visor: '#7dd8ff'
  },
  personal: {
    cloth: '#1e3b35',
    clothDark: '#132722',
    plate: '#2f6b5c',
    plateLight: '#57a68f',
    trim: '#d8b45a',
    visor: '#9ffff0'
  }
};

function drawRifle(ctx: Ctx, x: number, y: number, p: SoldierPalette) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.16);
  ctx.fillStyle = '#1b2327';
  rrect(ctx, -13, 0.5, 11, 5, 1.5);
  ctx.fill();
  ctx.fillStyle = '#2d3a40';
  rrect(ctx, -3, -1.5, 19, 6, 1.5);
  ctx.fill();
  ctx.fillStyle = '#151d21';
  rrect(ctx, 15, 0.5, 12, 3, 1);
  ctx.fill();
  ctx.fillStyle = '#232e33';
  rrect(ctx, 2, 4, 5, 7, 1);
  ctx.fill();
  ctx.fillStyle = '#39474e';
  ctx.fillRect(4, -4, 7, 2);
  ctx.fillStyle = alpha(p.visor, 0.55);
  ctx.fillRect(5, -3.6, 2, 1);
  ctx.restore();
}

function drawSoldier(ctx: Ctx, p: SoldierPalette, frame: number) {
  const cx = 29;
  const swing = frame === 0 ? 0 : frame === 1 ? -3 : 3;
  const bob = frame === 0 ? 0 : -1;

  const leg = (x: number, dx: number) => {
    ctx.fillStyle = shade(p.cloth, 8);
    ctx.beginPath();
    ctx.moveTo(x - 6, 58 + bob);
    ctx.lineTo(x + 6, 58 + bob);
    ctx.lineTo(x + 5 + dx, 82);
    ctx.lineTo(x - 5 + dx, 82);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = p.plate;
    rrect(ctx, x - 5 + dx * 0.4, 67 + bob, 10, 6, 2);
    ctx.fill();
    ctx.fillStyle = '#141c20';
    rrect(ctx, x - 6 + dx, 82, 13, 8, 2);
    ctx.fill();
    ctx.fillStyle = alpha('#8fa9b5', 0.25);
    ctx.fillRect(x - 5 + dx, 83, 10, 1);
  };
  leg(cx - 8, swing);
  leg(cx + 8, -swing);

  // рюкзак с антенной
  ctx.fillStyle = p.clothDark;
  rrect(ctx, cx - 19, 30 + bob, 12, 22, 3);
  ctx.fill();
  ctx.fillStyle = alpha('#000000', 0.28);
  ctx.fillRect(cx - 17, 34 + bob, 8, 2);
  ctx.strokeStyle = p.trim;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cx - 14, 30 + bob);
  ctx.lineTo(cx - 18, 12 + bob);
  ctx.stroke();

  // торс
  const torso = ctx.createLinearGradient(cx - 14, 26, cx + 14, 56);
  torso.addColorStop(0, p.plateLight);
  torso.addColorStop(0.5, p.plate);
  torso.addColorStop(1, p.cloth);
  ctx.fillStyle = torso;
  rrect(ctx, cx - 13, 26 + bob, 26, 30, 6);
  ctx.fill();
  ctx.fillStyle = alpha('#ffffff', 0.1);
  rrect(ctx, cx - 9, 30 + bob, 18, 10, 3);
  ctx.fill();
  ctx.fillStyle = alpha('#000000', 0.22);
  for (let i = 0; i < 3; i++) ctx.fillRect(cx - 10, 42 + i * 4 + bob, 20, 1);
  ctx.fillStyle = p.clothDark;
  ctx.fillRect(cx - 13, 52 + bob, 26, 4);
  ctx.fillStyle = p.plate;
  ctx.fillRect(cx - 12, 53 + bob, 6, 5);
  ctx.fillRect(cx + 5, 53 + bob, 6, 5);

  // наплечники
  for (const side of [-1, 1]) {
    const x = cx + side * 14;
    const g = ctx.createRadialGradient(x - side * 2, 30 + bob, 1, x, 32 + bob, 11);
    g.addColorStop(0, p.plateLight);
    g.addColorStop(1, p.clothDark);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x, 32 + bob, 8, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // руки
  ctx.fillStyle = p.cloth;
  rrect(ctx, cx - 20, 34 + bob, 7, 16, 3);
  ctx.fill();
  rrect(ctx, cx + 13, 34 + bob, 7, 16, 3);
  ctx.fill();
  ctx.fillStyle = '#1b262c';
  ctx.beginPath();
  ctx.arc(cx - 16, 51 + bob, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx + 16, 50 + bob, 4, 0, Math.PI * 2);
  ctx.fill();

  // шея и шлем
  ctx.fillStyle = p.clothDark;
  rrect(ctx, cx - 6, 17 + bob, 12, 10, 3);
  ctx.fill();
  const helmet = ctx.createLinearGradient(cx - 10, 5, cx + 10, 24);
  helmet.addColorStop(0, p.plateLight);
  helmet.addColorStop(0.55, p.plate);
  helmet.addColorStop(1, p.clothDark);
  ctx.fillStyle = helmet;
  ctx.beginPath();
  ctx.ellipse(cx, 14 + bob, 9.5, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0a1216';
  rrect(ctx, cx - 7, 13 + bob, 14, 6, 3);
  ctx.fill();
  ctx.fillStyle = p.visor;
  rrect(ctx, cx - 6, 14.5 + bob, 12, 2.6, 1.3);
  ctx.fill();
  ctx.fillStyle = alpha(p.visor, 0.16);
  rrect(ctx, cx - 8, 12 + bob, 16, 8, 4);
  ctx.fill();
  ctx.fillStyle = alpha('#ffffff', 0.18);
  ctx.beginPath();
  ctx.ellipse(cx - 3, 8 + bob, 5, 3, -0.3, 0, Math.PI * 2);
  ctx.fill();

  drawRifle(ctx, cx + 1, 40 + bob, p);
  // тонкий контур для читаемости на траве
  ctx.strokeStyle = alpha('#040a08', 0.35);
  ctx.lineWidth = 1;
  rrect(ctx, cx - 13, 26 + bob, 26, 30, 6);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(cx, 14 + bob, 9.5, 10, 0, 0, Math.PI * 2);
  ctx.stroke();
}

function drawSectoid(ctx: Ctx, frame: number) {
  const cx = 26;
  const bob = frame === 1 ? -2 : 0;
  // ноги
  ctx.fillStyle = '#5f7a4a';
  rrect(ctx, cx - 8, 54 + bob, 6, 20, 2);
  ctx.fill();
  rrect(ctx, cx + 2, 54 + bob, 6, 20, 2);
  ctx.fill();
  ctx.fillStyle = '#33422a';
  rrect(ctx, cx - 9, 72 + bob, 8, 5, 2);
  ctx.fill();
  rrect(ctx, cx + 1, 72 + bob, 8, 5, 2);
  ctx.fill();
  // туника
  const robe = ctx.createLinearGradient(cx - 12, 34, cx + 12, 60);
  robe.addColorStop(0, '#7d6f9a');
  robe.addColorStop(1, '#443a5c');
  ctx.fillStyle = robe;
  ctx.beginPath();
  ctx.moveTo(cx - 11, 34 + bob);
  ctx.lineTo(cx + 11, 34 + bob);
  ctx.lineTo(cx + 9, 58 + bob);
  ctx.lineTo(cx - 9, 58 + bob);
  ctx.closePath();
  ctx.fill();
  // руки
  ctx.fillStyle = '#93b573';
  rrect(ctx, cx - 15, 36 + bob, 5, 15, 2);
  ctx.fill();
  rrect(ctx, cx + 10, 36 + bob, 5, 15, 2);
  ctx.fill();
  // корпус
  const body = ctx.createLinearGradient(cx - 10, 26, cx + 10, 44);
  body.addColorStop(0, '#c4e39a');
  body.addColorStop(1, '#8aa966');
  ctx.fillStyle = body;
  rrect(ctx, cx - 10, 28 + bob, 20, 16, 6);
  ctx.fill();
  // голова
  const head = ctx.createRadialGradient(cx - 5, 12 + bob, 2, cx, 18 + bob, 20);
  head.addColorStop(0, '#dff5bd');
  head.addColorStop(0.6, '#b6d98a');
  head.addColorStop(1, '#84a365');
  ctx.fillStyle = head;
  ctx.beginPath();
  ctx.ellipse(cx, 17 + bob, 13, 15, 0, 0, Math.PI * 2);
  ctx.fill();
  // глаза
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#050d08';
    ctx.beginPath();
    ctx.ellipse(cx + side * 5.5, 17 + bob, 4.6, 7, side * 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = alpha('#8affd6', 0.75);
    ctx.beginPath();
    ctx.ellipse(cx + side * 6.5, 14 + bob, 1.4, 2.2, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // рот
  ctx.strokeStyle = alpha('#3c4a2c', 0.8);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cx - 4, 28 + bob);
  ctx.lineTo(cx + 4, 28 + bob);
  ctx.stroke();
  // плазменный пистолет
  ctx.fillStyle = '#2b3a34';
  rrect(ctx, cx + 12, 44 + bob, 14, 4, 1.5);
  ctx.fill();
  ctx.fillStyle = alpha('#7dffc0', 0.8);
  ctx.fillRect(cx + 23, 45 + bob, 3, 2);
}

function drawMuton(ctx: Ctx, frame: number) {
  const cx = 33;
  const bob = frame === 1 ? -1 : 0;
  // ноги
  ctx.fillStyle = '#5d3a1e';
  rrect(ctx, cx - 13, 60 + bob, 10, 26, 3);
  ctx.fill();
  rrect(ctx, cx + 3, 60 + bob, 10, 26, 3);
  ctx.fill();
  ctx.fillStyle = '#2a1a0c';
  rrect(ctx, cx - 14, 82 + bob, 12, 6, 2);
  ctx.fill();
  rrect(ctx, cx + 2, 82 + bob, 12, 6, 2);
  ctx.fill();
  // торс
  const torso = ctx.createLinearGradient(cx - 20, 24, cx + 20, 62);
  torso.addColorStop(0, '#a86a3c');
  torso.addColorStop(0.55, '#7c4a26');
  torso.addColorStop(1, '#4d2d16');
  ctx.fillStyle = torso;
  rrect(ctx, cx - 19, 26 + bob, 38, 36, 9);
  ctx.fill();
  // броневые пластины
  ctx.fillStyle = alpha('#3a3f45', 0.85);
  rrect(ctx, cx - 15, 30 + bob, 30, 12, 4);
  ctx.fill();
  ctx.fillStyle = alpha('#7f8791', 0.35);
  rrect(ctx, cx - 13, 31 + bob, 26, 4, 2);
  ctx.fill();
  ctx.fillStyle = alpha('#2b2f34', 0.8);
  for (let i = 0; i < 3; i++) ctx.fillRect(cx - 16, 45 + i * 5 + bob, 32, 2);
  // наплечники
  for (const side of [-1, 1]) {
    ctx.fillStyle = side < 0 ? '#8a5a30' : '#6b4423';
    ctx.beginPath();
    ctx.ellipse(cx + side * 21, 32 + bob, 11, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = alpha('#d8a06a', 0.3);
    ctx.beginPath();
    ctx.ellipse(cx + side * 23, 29 + bob, 6, 4, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // руки
  ctx.fillStyle = '#94592c';
  rrect(ctx, cx - 28, 36 + bob, 9, 22, 4);
  ctx.fill();
  rrect(ctx, cx + 19, 36 + bob, 9, 22, 4);
  ctx.fill();
  // голова в шлеме
  ctx.fillStyle = '#8a6a3a';
  rrect(ctx, cx - 11, 12 + bob, 22, 16, 5);
  ctx.fill();
  ctx.fillStyle = '#2b2a24';
  rrect(ctx, cx - 9, 18 + bob, 18, 6, 2);
  ctx.fill();
  ctx.fillStyle = '#ff6b3d';
  rrect(ctx, cx - 8, 19 + bob, 16, 2.4, 1.2);
  ctx.fill();
  ctx.fillStyle = alpha('#ff8a4a', 0.35);
  rrect(ctx, cx - 10, 17 + bob, 20, 8, 3);
  ctx.fill();
  // тяжёлая плазма
  ctx.fillStyle = '#242c30';
  rrect(ctx, cx + 14, 44 + bob, 22, 7, 2);
  ctx.fill();
  ctx.fillStyle = '#39474e';
  rrect(ctx, cx + 30, 45 + bob, 8, 5, 2);
  ctx.fill();
  ctx.fillStyle = alpha('#ff9a4a', 0.85);
  ctx.fillRect(cx + 34, 46.5 + bob, 3, 2);
}

function drawFloater(ctx: Ctx, frame: number) {
  const cx = 26;
  const bob = frame === 1 ? -3 : 0;
  // реактивное свечение
  const jet = ctx.createRadialGradient(cx, 66 + bob, 1, cx, 66 + bob, 14);
  jet.addColorStop(0, 'rgba(255,214,140,0.75)');
  jet.addColorStop(0.45, 'rgba(255,140,60,0.4)');
  jet.addColorStop(1, 'rgba(255,90,20,0)');
  ctx.fillStyle = jet;
  ctx.beginPath();
  ctx.ellipse(cx, 66 + bob, 12, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  // рваный плащ
  const cloak = ctx.createLinearGradient(cx - 12, 34, cx + 12, 62);
  cloak.addColorStop(0, '#8d7fa8');
  cloak.addColorStop(1, '#4a3f5c');
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(cx - 12, 34 + bob);
  ctx.lineTo(cx + 12, 34 + bob);
  ctx.lineTo(cx + 10, 58 + bob);
  ctx.lineTo(cx + 4, 54 + bob);
  ctx.lineTo(cx, 60 + bob);
  ctx.lineTo(cx - 5, 53 + bob);
  ctx.lineTo(cx - 10, 58 + bob);
  ctx.closePath();
  ctx.fill();
  // корпус
  ctx.fillStyle = '#d9c9ea';
  rrect(ctx, cx - 9, 30 + bob, 18, 14, 5);
  ctx.fill();
  // руки
  ctx.fillStyle = '#c3b1d8';
  rrect(ctx, cx - 14, 34 + bob, 5, 14, 2);
  ctx.fill();
  rrect(ctx, cx + 9, 34 + bob, 5, 14, 2);
  ctx.fill();
  // голова
  const head = ctx.createRadialGradient(cx - 4, 16 + bob, 2, cx, 22 + bob, 18);
  head.addColorStop(0, '#f6ecff');
  head.addColorStop(1, '#bda6d6');
  ctx.fillStyle = head;
  ctx.beginPath();
  ctx.ellipse(cx, 21 + bob, 11, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#241a30';
  rrect(ctx, cx - 8, 19 + bob, 16, 5, 2.5);
  ctx.fill();
  ctx.fillStyle = alpha('#c9a0ff', 0.9);
  rrect(ctx, cx - 7, 20.5 + bob, 14, 2, 1);
  ctx.fill();
  // оружие
  ctx.fillStyle = '#33413a';
  rrect(ctx, cx + 12, 42 + bob, 13, 3.5, 1.5);
  ctx.fill();
}

/* ------------------------------------------------------------------ */
/*  Эффекты                                                            */
/* ------------------------------------------------------------------ */

function drawFx(scene: Phaser.Scene) {
  makeTexture(scene, 'fx-fire', 32, 44, (ctx) => {
    const flame = (x: number, h: number, w: number, colors: [string, string, string]) => {
      const g = ctx.createLinearGradient(0, 44, 0, 44 - h);
      g.addColorStop(0, colors[0]);
      g.addColorStop(0.55, colors[1]);
      g.addColorStop(1, colors[2]);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(x, 44);
      ctx.quadraticCurveTo(x - w, 44 - h * 0.5, x, 44 - h);
      ctx.quadraticCurveTo(x + w, 44 - h * 0.5, x, 44);
      ctx.closePath();
      ctx.fill();
    };
    flame(16, 40, 11, ['rgba(255,120,20,0.15)', 'rgba(255,160,40,0.75)', 'rgba(255,245,190,0.95)']);
    flame(9, 26, 7, ['rgba(255,90,10,0.1)', 'rgba(255,140,30,0.6)', 'rgba(255,220,120,0.85)']);
    flame(23, 30, 7, ['rgba(255,90,10,0.1)', 'rgba(255,140,30,0.6)', 'rgba(255,230,140,0.85)']);
  });

  makeTexture(scene, 'fx-smoke', 44, 44, (ctx) => {
    for (let i = 0; i < 5; i++) {
      const x = 22 + Math.cos(i * 2.1) * 7;
      const y = 22 + Math.sin(i * 1.7) * 7;
      const g = ctx.createRadialGradient(x, y, 1, x, y, 16);
      g.addColorStop(0, 'rgba(150,150,150,0.30)');
      g.addColorStop(1, 'rgba(90,90,90,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, 16, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  makeTexture(scene, 'fx-spark', 10, 10, (ctx) => {
    const g = ctx.createRadialGradient(5, 5, 0, 5, 5, 5);
    g.addColorStop(0, 'rgba(255,255,230,1)');
    g.addColorStop(0.45, 'rgba(255,190,80,0.85)');
    g.addColorStop(1, 'rgba(255,120,20,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(5, 5, 5, 0, Math.PI * 2);
    ctx.fill();
  });

  makeTexture(scene, 'fx-muzzle', 30, 30, (ctx) => {
    const g = ctx.createRadialGradient(15, 15, 1, 15, 15, 14);
    g.addColorStop(0, 'rgba(255,255,240,1)');
    g.addColorStop(0.4, 'rgba(255,205,110,0.8)');
    g.addColorStop(1, 'rgba(255,140,30,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const rad = i % 2 === 0 ? 14 : 5;
      const x = 15 + Math.cos(a) * rad;
      const y = 15 + Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
  });

  // Мягкое облако тумана войны: ромб с размытыми краями, соседние клетки перекрываются
  makeTexture(scene, 'fx-fog', 80, 48, (ctx) => {
    if ('filter' in ctx) ctx.filter = 'blur(3px)';
    const hw = 40;
    const hh = 24;
    const cx = 40;
    const cy = 24;
    const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, hw * 0.9);
    g.addColorStop(0, 'rgba(3,9,11,1)');
    g.addColorStop(0.75, 'rgba(3,9,11,0.95)');
    g.addColorStop(1, 'rgba(3,9,11,0.55)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(cx, cy - hh);
    ctx.lineTo(cx + hw, cy);
    ctx.lineTo(cx, cy + hh);
    ctx.lineTo(cx - hw, cy);
    ctx.closePath();
    ctx.fill();
  });

  makeTexture(scene, 'unit-shadow', 72, 32, (ctx) => {
    const g = ctx.createRadialGradient(36, 16, 1, 36, 16, 34);
    g.addColorStop(0, 'rgba(0,0,0,0.45)');
    g.addColorStop(0.55, 'rgba(0,0,0,0.22)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(36, 16, 34, 14, 0, 0, Math.PI * 2);
    ctx.fill();
  });
}

/** Все процедурные текстуры боя. */
export function generateBattleTextures(scene: Phaser.Scene) {
  const kinds: GroundKind[] = ['grass', 'dirt', 'road', 'floor'];
  for (const kind of kinds) {
    for (let variant = 0; variant < 3; variant++) {
      groundTile(scene, `tile-${kind}-${variant}`, kind, variant);
    }
    // базовый ключ (вариант 0) — на случай обращений без индекса
    groundTile(scene, `tile-${kind}`, kind, 0);
  }

  drawTree(scene, 'obj-tree', 101);
  drawTree(scene, 'obj-tree-2', 907, true);
  drawWall(scene);
  drawUfoHull(scene);
  drawCrate(scene);
  drawRock(scene);
  drawBush(scene);

  const armorKeys = ['none', 'kevlar', 'personal'] as const;
  for (const armor of armorKeys) {
    const palette = SOLDIER_PALETTES[armor];
    for (let frame = 0; frame < 3; frame++) {
      const suffix = frame === 0 ? '' : `-walk${frame}`;
      makeTexture(scene, `unit-soldier-${armor}${suffix}`, 58, 94, (ctx) => drawSoldier(ctx, palette, frame));
    }
  }
  // Классический ключ (без брони) для совместимости.
  makeTexture(scene, 'unit-soldier', 58, 94, (ctx) => drawSoldier(ctx, SOLDIER_PALETTES.none, 0));

  for (let frame = 0; frame < 2; frame++) {
    const suffix = frame === 0 ? '' : '-walk1';
    makeTexture(scene, `unit-sectoid${suffix}`, 52, 84, (ctx) => drawSectoid(ctx, frame));
    makeTexture(scene, `unit-muton${suffix}`, 68, 96, (ctx) => drawMuton(ctx, frame));
    makeTexture(scene, `unit-floater${suffix}`, 52, 84, (ctx) => drawFloater(ctx, frame));
  }

  drawFx(scene);
}

/** Маска суши для глобуса (360x180, 1° на пиксель). */
const CONTINENTS: Array<Array<[number, number]>> = [
  // Северная Америка
  [
    [-168, 65], [-150, 70], [-120, 72], [-95, 74], [-75, 68], [-60, 55], [-55, 47], [-70, 40],
    [-80, 30], [-97, 26], [-108, 24], [-118, 32], [-125, 42], [-135, 58], [-155, 60]
  ],
  // Южная Америка
  [
    [-80, 9], [-62, 11], [-50, 0], [-35, -6], [-40, -22], [-55, -35], [-68, -52], [-75, -40],
    [-72, -20], [-80, -5]
  ],
  // Европа
  [
    [-10, 36], [-2, 43], [4, 43], [12, 38], [18, 40], [28, 41], [38, 47], [40, 55], [30, 60],
    [22, 65], [12, 58], [4, 55], [-4, 48], [-9, 43]
  ],
  // Африка
  [
    [-17, 20], [-5, 34], [12, 37], [26, 32], [35, 30], [43, 12], [51, 12], [42, -2], [40, -16],
    [32, -28], [18, -34], [12, -18], [9, 0], [-8, 4], [-16, 12]
  ],
  // Азия
  [
    [38, 47], [55, 52], [70, 60], [95, 72], [125, 73], [150, 70], [170, 66], [165, 55], [145, 48],
    [135, 40], [122, 32], [115, 22], [105, 12], [100, 20], [92, 22], [80, 10], [72, 20], [62, 24],
    [52, 30], [44, 38]
  ],
  // Австралия
  [
    [113, -22], [128, -12], [142, -11], [152, -26], [147, -38], [130, -33], [115, -35]
  ],
  // Гренландия
  [
    [-45, 60], [-25, 68], [-20, 80], [-55, 82], [-58, 70]
  ],
  // Великобритания
  [[-6, 50], [1, 51], [0, 58], [-5, 58], [-8, 54]],
  // Япония
  [[130, 32], [140, 36], [145, 44], [141, 45], [135, 36]],
  // Мадагаскар
  [[44, -12], [50, -16], [48, -25], [43, -22]],
  // Новая Зеландия
  [[167, -45], [174, -41], [178, -38], [173, -35], [168, -42]]
];

function pointInPoly(x: number, y: number, poly: Array<[number, number]>): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function buildEarthMask(): Uint8Array {
  const W = 360;
  const H = 180;
  const mask = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    const lat = 90 - y;
    for (let x = 0; x < W; x++) {
      const lon = x - 180;
      let land = 0;
      if (lat < -66) land = 1;
      for (const poly of CONTINENTS) {
        if (pointInPoly(lon, lat, poly)) {
          land = 1;
          break;
        }
      }
      mask[y * W + x] = land;
    }
  }
  return mask;
}
