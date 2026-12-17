// Генерация PNG-иконок без внешних зависимостей (PNG + zlib).
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';

function crc32(buf) {
  let c;
  const table = [];
  for (let n = 0; n < 256; n++) {
    c = n;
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

function png(width, height, pixelFn) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  let o = 0;
  for (let y = 0; y < height; y++) {
    raw[o++] = 0;
    for (let x = 0; x < width; x++) {
      const [r, g, b, a] = pixelFn(x / width, y / height);
      raw[o++] = r;
      raw[o++] = g;
      raw[o++] = b;
      raw[o++] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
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
  const cx = 0.5;
  const cy = 0.5;
  const bg = [5, 12, 8, 255];
  const d = Math.hypot(u - cx, v - cy);
  // фон-градиент
  let r = 6 + 26 * (1 - d);
  let g = 16 + 52 * (1 - d);
  let b = 12 + 30 * (1 - d);
  // луч
  const inBeam = v > 0.56 && Math.abs(u - cx) < (v - 0.56) * 0.62;
  if (inBeam) {
    const k = 1 - (v - 0.56) / 0.45;
    r = r * (1 - k) + 125 * k;
    g = g * (1 - k) + 255 * k;
    b = b * (1 - k) + 192 * k;
  }
  // корпус тарелки
  const ell = Math.hypot((u - cx) / 0.38, (v - 0.45) / 0.105);
  if (ell < 1) {
    const shade = 0.55 + 0.45 * (1 - Math.abs(v - 0.45) / 0.105);
    r = 150 * shade;
    g = 196 * shade;
    b = 172 * shade;
  }
  // кабина
  const dome = Math.hypot((u - cx) / 0.18, (v - 0.41) / 0.11);
  if (dome < 1) {
    r = 150 + 60 * (1 - dome);
    g = 230;
    b = 200;
  }
  // огни
  for (const lx of [0.24, 0.36, 0.64, 0.76]) {
    if (Math.hypot((u - lx) * 1.0, (v - 0.465) * 3.4) < 0.035) {
      r = 125;
      g = 255;
      b = 192;
    }
  }
  return [Math.min(255, r), Math.min(255, g), Math.min(255, b), 255];
}

for (const size of [192, 512]) {
  writeFileSync(new URL(`../public/icon-${size}.png`, import.meta.url), png(size, size, draw));
  console.log(`public/icon-${size}.png`);
}
