import Phaser from 'phaser';
import { TILE_H, TILE_W } from './iso';

/** Утилита: создаёт canvas-текстуру и рисует её содержимое. */
function makeTexture(
  scene: Phaser.Scene,
  key: string,
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D) => void
) {
  if (scene.textures.exists(key)) return;
  const canvasTexture = scene.textures.createCanvas(key, width, height);
  if (!canvasTexture) return;
  const ctx = canvasTexture.getContext();
  ctx.clearRect(0, 0, width, height);
  draw(ctx);
  canvasTexture.refresh();
}

function noise(ctx: CanvasRenderingContext2D, w: number, h: number, alpha: number, seed = 1) {
  let s = seed;
  const rand = () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
  for (let i = 0; i < (w * h) / 22; i++) {
    const x = Math.floor(rand() * w);
    const y = Math.floor(rand() * h);
    const v = Math.floor(rand() * 40);
    ctx.fillStyle = `rgba(${v},${v},${v},${alpha})`;
    ctx.fillRect(x, y, 2, 1);
  }
}

function diamond(ctx: CanvasRenderingContext2D, fill: string, inset = 0) {
  const hw = TILE_W / 2 - inset;
  const hh = TILE_H / 2 - inset / 2;
  ctx.beginPath();
  ctx.moveTo(TILE_W / 2, TILE_H / 2 - hh);
  ctx.lineTo(TILE_W / 2 + hw, TILE_H / 2);
  ctx.lineTo(TILE_W / 2, TILE_H / 2 + hh);
  ctx.lineTo(TILE_W / 2 - hw, TILE_H / 2);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

/** Все процедурные текстуры боя. */
export function generateBattleTextures(scene: Phaser.Scene) {
  const ground: Array<[string, string, string]> = [
    ['tile-grass', '#37502c', '#253a1f'],
    ['tile-dirt', '#4a3a26', '#33291b'],
    ['tile-road', '#3c3c3f', '#2b2b2e'],
    ['tile-floor', '#4c4a44', '#3a3833']
  ];
  for (const [key, base, edge] of ground) {
    makeTexture(scene, key, TILE_W, TILE_H, (ctx) => {
      diamond(ctx, base);
      ctx.save();
      diamond(ctx, 'transparent');
      ctx.clip();
      noise(ctx, TILE_W, TILE_H, 0.35, key.length * 31);
      ctx.strokeStyle = edge;
      ctx.lineWidth = 1;
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.moveTo(TILE_W / 2, 0);
      ctx.lineTo(TILE_W, TILE_H / 2);
      ctx.lineTo(TILE_W / 2, TILE_H);
      ctx.lineTo(0, TILE_H / 2);
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    });
  }

  // Дерево
  makeTexture(scene, 'obj-tree', TILE_W, 96, (ctx) => {
    const cx = TILE_W / 2;
    ctx.fillStyle = '#3b2a19';
    ctx.fillRect(cx - 4, 62, 8, 30);
    const blobs: Array<[number, number, number, string]> = [
      [cx, 44, 26, '#1f3d1c'],
      [cx - 12, 52, 18, '#264a20'],
      [cx + 13, 50, 17, '#2b5525'],
      [cx + 2, 30, 20, '#315f28']
    ];
    for (const [x, y, r, color] of blobs) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(150,210,120,0.22)';
    for (let i = 0; i < 24; i++) {
      const x = cx + Math.sin(i * 3.1) * 20;
      const y = 28 + ((i * 13) % 34);
      ctx.fillRect(x, y, 3, 3);
    }
  });

  // Стена (куб)
  makeTexture(scene, 'obj-wall', TILE_W, 72, (ctx) => {
    const top = 16;
    ctx.fillStyle = '#8b8b84';
    ctx.beginPath();
    ctx.moveTo(0, top);
    ctx.lineTo(TILE_W / 2, 0);
    ctx.lineTo(TILE_W, top);
    ctx.lineTo(TILE_W / 2, top * 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#5f5f59';
    ctx.beginPath();
    ctx.moveTo(0, top);
    ctx.lineTo(TILE_W / 2, top * 2);
    ctx.lineTo(TILE_W / 2, TILE_H + top * 2);
    ctx.lineTo(0, TILE_H + top);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#3f3f3a';
    ctx.beginPath();
    ctx.moveTo(TILE_W, top);
    ctx.lineTo(TILE_W / 2, top * 2);
    ctx.lineTo(TILE_W / 2, TILE_H + top * 2);
    ctx.lineTo(TILE_W, TILE_H + top);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.moveTo(TILE_W / 2, top * 2);
    ctx.lineTo(TILE_W / 2, TILE_H + top * 2);
    ctx.stroke();
  });

  // Корпус НЛО — сегмент обшивки с зелёной подсветкой
  makeTexture(scene, 'obj-ufo_hull', TILE_W, 62, (ctx) => {
    const top = 12;
    // верхняя грань
    const grad = ctx.createLinearGradient(0, 0, TILE_W, 0);
    grad.addColorStop(0, '#6d7f91');
    grad.addColorStop(0.45, '#aebfcd');
    grad.addColorStop(1, '#5a6b7c');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, top);
    ctx.lineTo(TILE_W / 2, 0);
    ctx.lineTo(TILE_W, top);
    ctx.lineTo(TILE_W / 2, top * 2);
    ctx.closePath();
    ctx.fill();
    // левая грань
    ctx.fillStyle = '#39444f';
    ctx.beginPath();
    ctx.moveTo(0, top);
    ctx.lineTo(TILE_W / 2, top * 2);
    ctx.lineTo(TILE_W / 2, TILE_H + top * 2);
    ctx.lineTo(0, TILE_H + top);
    ctx.closePath();
    ctx.fill();
    // правая грань
    ctx.fillStyle = '#252e37';
    ctx.beginPath();
    ctx.moveTo(TILE_W, top);
    ctx.lineTo(TILE_W / 2, top * 2);
    ctx.lineTo(TILE_W / 2, TILE_H + top * 2);
    ctx.lineTo(TILE_W, TILE_H + top);
    ctx.closePath();
    ctx.fill();
    // подсветка
    ctx.strokeStyle = 'rgba(125,255,192,0.65)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(6, top + 4);
    ctx.lineTo(TILE_W / 2, top + 1);
    ctx.lineTo(TILE_W - 6, top + 4);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,0.4)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(TILE_W / 2, top * 2);
    ctx.lineTo(TILE_W / 2, TILE_H + top * 2);
    ctx.stroke();
  });

  // Ящик
  makeTexture(scene, 'obj-crate', TILE_W, 52, (ctx) => {
    ctx.fillStyle = '#7a5c34';
    ctx.fillRect(16, 14, 32, 30);
    ctx.fillStyle = '#98733f';
    ctx.fillRect(16, 14, 32, 6);
    ctx.strokeStyle = '#4b3720';
    ctx.strokeRect(16, 14, 32, 30);
    ctx.beginPath();
    ctx.moveTo(16, 14);
    ctx.lineTo(48, 44);
    ctx.moveTo(48, 14);
    ctx.lineTo(16, 44);
    ctx.stroke();
  });

  // Камень
  makeTexture(scene, 'obj-rock', TILE_W, 44, (ctx) => {
    ctx.fillStyle = '#6d6b66';
    ctx.beginPath();
    ctx.moveTo(14, 40);
    ctx.lineTo(22, 20);
    ctx.lineTo(38, 12);
    ctx.lineTo(52, 26);
    ctx.lineTo(46, 40);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#8d8b85';
    ctx.beginPath();
    ctx.moveTo(22, 20);
    ctx.lineTo(38, 12);
    ctx.lineTo(40, 24);
    ctx.lineTo(26, 30);
    ctx.closePath();
    ctx.fill();
  });

  // Куст
  makeTexture(scene, 'obj-bush', TILE_W, 34, (ctx) => {
    const blobs: Array<[number, number, number]> = [
      [26, 22, 10],
      [38, 22, 11],
      [32, 16, 10]
    ];
    for (const [x, y, r] of blobs) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = '#2f5a2a';
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(120,190,110,0.35)';
    ctx.fillRect(28, 14, 3, 3);
    ctx.fillRect(36, 18, 3, 3);
  });

  // Боец X-COM
  makeTexture(scene, 'unit-soldier', 46, 76, (ctx) => {
    // тень
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(23, 70, 14, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    // ноги
    ctx.fillStyle = '#22323c';
    ctx.fillRect(15, 48, 7, 21);
    ctx.fillRect(25, 48, 7, 21);
    // сапоги
    ctx.fillStyle = '#101a20';
    ctx.fillRect(13, 66, 10, 5);
    ctx.fillRect(24, 66, 10, 5);
    // корпус
    ctx.fillStyle = '#2d414d';
    ctx.fillRect(14, 28, 19, 22);
    // броня
    ctx.fillStyle = '#4a7d8c';
    ctx.fillRect(13, 26, 21, 14);
    ctx.fillStyle = '#63a3b5';
    ctx.fillRect(15, 28, 17, 4);
    // руки
    ctx.fillStyle = '#3b6570';
    ctx.fillRect(9, 30, 5, 15);
    ctx.fillRect(33, 30, 5, 15);
    // голова
    ctx.fillStyle = '#dbe8ec';
    ctx.fillRect(17, 13, 13, 13);
    // шлем
    ctx.fillStyle = '#3a5f6c';
    ctx.fillRect(15, 10, 17, 6);
    // визор
    ctx.fillStyle = '#0d161c';
    ctx.fillRect(18, 19, 11, 5);
    ctx.fillStyle = '#6ad4a0';
    ctx.fillRect(19, 20, 9, 2);
    // оружие
    ctx.fillStyle = '#2a3a42';
    ctx.fillRect(26, 34, 16, 4);
    ctx.fillStyle = '#16232a';
    ctx.fillRect(30, 38, 5, 7);
    // рюкзак
    ctx.fillStyle = '#1a2a32';
    ctx.fillRect(8, 28, 6, 13);
  });

  // Сектоид
  makeTexture(scene, 'unit-sectoid', 44, 72, (ctx) => {
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(22, 66, 12, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    // ноги
    ctx.fillStyle = '#8fb36a';
    ctx.fillRect(15, 44, 5, 20);
    ctx.fillRect(24, 44, 5, 20);
    // тело
    ctx.fillStyle = '#b6d98a';
    ctx.fillRect(13, 26, 18, 20);
    ctx.fillStyle = '#9dc073';
    ctx.fillRect(11, 24, 22, 9);
    // руки
    ctx.fillStyle = '#a6c97c';
    ctx.fillRect(8, 27, 4, 14);
    ctx.fillRect(32, 27, 4, 14);
    // голова
    ctx.fillStyle = '#cbeaa6';
    ctx.beginPath();
    ctx.ellipse(22, 15, 12, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    // глаза
    ctx.fillStyle = '#08100b';
    ctx.beginPath();
    ctx.ellipse(16, 15, 4, 6.5, 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(28, 15, 4, 6.5, -0.35, 0, Math.PI * 2);
    ctx.fill();
    // оружие
    ctx.fillStyle = '#33413a';
    ctx.fillRect(27, 30, 13, 3);
  });

  // Мутон
  makeTexture(scene, 'unit-muton', 50, 80, (ctx) => {
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(25, 74, 15, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8d5b34';
    ctx.fillRect(15, 50, 8, 22);
    ctx.fillRect(27, 50, 8, 22);
    ctx.fillStyle = '#c78a5a';
    ctx.fillRect(12, 26, 26, 26);
    ctx.fillStyle = '#8d5b34';
    ctx.fillRect(10, 22, 30, 12);
    // голова
    ctx.fillStyle = '#e0b58a';
    ctx.fillRect(17, 8, 16, 16);
    ctx.fillStyle = '#3a1f10';
    ctx.fillRect(19, 15, 12, 4);
    // руки
    ctx.fillStyle = '#a86c3f';
    ctx.fillRect(6, 26, 6, 22);
    ctx.fillRect(38, 26, 6, 22);
    // тяжёлая плазма
    ctx.fillStyle = '#2b2b2b';
    ctx.fillRect(36, 32, 16, 5);
  });

  // Плавунец
  makeTexture(scene, 'unit-floater', 46, 74, (ctx) => {
    ctx.fillStyle = 'rgba(150,110,220,0.28)';
    ctx.beginPath();
    ctx.ellipse(23, 64, 16, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d4b8e8';
    ctx.fillRect(16, 24, 14, 22);
    ctx.fillStyle = '#f0e0ff';
    ctx.beginPath();
    ctx.ellipse(23, 14, 11, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2a1a33';
    ctx.fillRect(16, 13, 14, 4);
    ctx.fillStyle = '#8f6fae';
    ctx.fillRect(12, 46, 5, 12);
    ctx.fillRect(29, 46, 5, 12);
    ctx.fillStyle = 'rgba(180,140,255,0.5)';
    ctx.beginPath();
    ctx.ellipse(23, 62, 18, 6, 0, 0, Math.PI * 2);
    ctx.fill();
  });

  // Огонь
  makeTexture(scene, 'fx-fire', 24, 32, (ctx) => {
    const grad = ctx.createRadialGradient(12, 22, 2, 12, 20, 14);
    grad.addColorStop(0, 'rgba(255,240,150,0.95)');
    grad.addColorStop(0.45, 'rgba(255,150,40,0.8)');
    grad.addColorStop(1, 'rgba(200,40,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(12, 2);
    ctx.quadraticCurveTo(24, 18, 12, 30);
    ctx.quadraticCurveTo(0, 18, 12, 2);
    ctx.fill();
  });

  makeTexture(scene, 'fx-smoke', 32, 32, (ctx) => {
    const grad = ctx.createRadialGradient(16, 16, 2, 16, 16, 16);
    grad.addColorStop(0, 'rgba(140,140,140,0.55)');
    grad.addColorStop(1, 'rgba(90,90,90,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(16, 16, 16, 0, Math.PI * 2);
    ctx.fill();
  });

  makeTexture(scene, 'fx-spark', 8, 8, (ctx) => {
    const grad = ctx.createRadialGradient(4, 4, 0, 4, 4, 4);
    grad.addColorStop(0, 'rgba(255,255,220,1)');
    grad.addColorStop(1, 'rgba(255,160,40,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(4, 4, 4, 0, Math.PI * 2);
    ctx.fill();
  });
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
