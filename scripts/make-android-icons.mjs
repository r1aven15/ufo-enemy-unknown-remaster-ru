// Иконки лаунчера для всех плотностей Android.
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';

function crc32(buf) {
  const table = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  let crc = 0xffffffff;
  for (const b of buf) crc = table[(crc ^ b) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function png(size, pixelFn) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  let o = 0;
  for (let y = 0; y < size; y++) {
    raw[o++] = 0;
    for (let x = 0; x < size; x++) {
      const [r, g, b, a] = pixelFn(x / size, y / size);
      raw[o++] = r;
      raw[o++] = g;
      raw[o++] = b;
      raw[o++] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
}
function draw(u, v) {
  const d = Math.hypot(u - 0.5, v - 0.5);
  let r = 6 + 26 * (1 - d);
  let g = 16 + 52 * (1 - d);
  let b = 12 + 30 * (1 - d);
  if (v > 0.56 && Math.abs(u - 0.5) < (v - 0.56) * 0.62) {
    const k = 1 - (v - 0.56) / 0.45;
    r = r * (1 - k) + 125 * k;
    g = g * (1 - k) + 255 * k;
    b = b * (1 - k) + 192 * k;
  }
  if (Math.hypot((u - 0.5) / 0.38, (v - 0.45) / 0.105) < 1) {
    const shade = 0.55 + 0.45 * (1 - Math.abs(v - 0.45) / 0.105);
    r = 150 * shade;
    g = 196 * shade;
    b = 172 * shade;
  }
  if (Math.hypot((u - 0.5) / 0.18, (v - 0.41) / 0.11) < 1) {
    r = 200;
    g = 235;
    b = 205;
  }
  for (const lx of [0.24, 0.36, 0.64, 0.76]) {
    if (Math.hypot((u - lx) * 1.0, (v - 0.465) * 3.4) < 0.035) {
      r = 125;
      g = 255;
      b = 192;
    }
  }
  return [Math.min(255, r), Math.min(255, g), Math.min(255, b), 255];
}
const sizes = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
for (const [density, size] of Object.entries(sizes)) {
  const dir = new URL(`../android/app/src/main/res/mipmap-${density}/`, import.meta.url);
  mkdirSync(dir, { recursive: true });
  const data = png(size, draw);
  for (const name of ['ic_launcher.png', 'ic_launcher_round.png', 'ic_launcher_foreground.png']) {
    writeFileSync(new URL(name, dir), data);
  }
  console.log(`mipmap-${density} (${size}px)`);
}
