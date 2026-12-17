import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const bg = [27, 54, 42];
const gold = [212, 168, 74];
const cream = [243, 230, 196];
const brown = [92, 58, 36];
const dark = [14, 28, 22];

function canvas(size) {
  const px = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i += 1) {
    px[i * 4] = bg[0];
    px[i * 4 + 1] = bg[1];
    px[i * 4 + 2] = bg[2];
    px[i * 4 + 3] = 255;
  }
  return px;
}

function scale(size, n) {
  return Math.round((n * size) / 48);
}

function dot(px, size, x, y, rgb) {
  if (x < 0 || y < 0 || x >= size || y >= size) return;
  const i = (y * size + x) * 4;
  px[i] = rgb[0];
  px[i + 1] = rgb[1];
  px[i + 2] = rgb[2];
  px[i + 3] = 255;
}

function fill(px, size, x0, y0, x1, y1, rgb) {
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) dot(px, size, x, y, rgb);
  }
}

function server(size) {
  const px = canvas(size);
  const s = (n) => scale(size, n);
  const peakY = s(8);
  const baseY = s(20);
  const left = s(4);
  const right = s(43);
  const peakX = s(24);
  for (let y = peakY; y <= baseY; y += 1) {
    const t = (y - peakY) / Math.max(1, baseY - peakY);
    const xL = Math.round(peakX + (left - peakX) * t);
    const xR = Math.round(peakX + (right - peakX) * t);
    for (let x = xL; x <= xR; x += 1) dot(px, size, x, y, gold);
  }
  fill(px, size, s(10), s(20), s(37), s(42), cream);
  fill(px, size, s(14), s(26), s(18), s(30), gold);
  fill(px, size, s(29), s(26), s(33), s(30), gold);
  fill(px, size, s(21), s(30), s(27), s(42), brown);
  return px;
}

function pack(size) {
  const px = canvas(size);
  const s = (n) => scale(size, n);
  fill(px, size, s(8), s(12), s(40), s(40), dark);
  fill(px, size, s(10), s(14), s(38), s(38), cream);
  fill(px, size, s(21), s(14), s(27), s(38), gold);
  fill(px, size, s(10), s(23), s(38), s(29), gold);
  return px;
}

function logExport(size) {
  const px = canvas(size);
  const s = (n) => scale(size, n);
  fill(px, size, s(8), s(6), s(30), s(42), dark);
  fill(px, size, s(10), s(8), s(28), s(40), cream);
  fill(px, size, s(14), s(16), s(24), s(18), gold);
  fill(px, size, s(14), s(22), s(24), s(24), gold);
  fill(px, size, s(14), s(28), s(24), s(30), gold);
  const y = s(22);
  for (let x = s(32); x <= s(42); x += 1) dot(px, size, x, y, gold);
  for (let i = 0; i <= s(5); i += 1) {
    dot(px, size, s(38) + i, y - i, gold);
    dot(px, size, s(38) + i, y + i, gold);
  }
  return px;
}

function dib(size, rgba) {
  const header = Buffer.alloc(40);
  header.writeUInt32LE(40, 0);
  header.writeInt32LE(size, 4);
  header.writeInt32LE(size * 2, 8);
  header.writeUInt16LE(1, 12);
  header.writeUInt16LE(32, 14);
  const stride = size * 4;
  const xor = Buffer.alloc(stride * size);
  for (let y = 0; y < size; y += 1) {
    const src = (size - 1 - y) * size * 4;
    const dst = y * stride;
    for (let x = 0; x < size; x += 1) {
      xor[dst + x * 4] = rgba[src + x * 4 + 2];
      xor[dst + x * 4 + 1] = rgba[src + x * 4 + 1];
      xor[dst + x * 4 + 2] = rgba[src + x * 4];
      xor[dst + x * 4 + 3] = 255;
    }
  }
  const maskStride = Math.ceil(size / 32) * 4;
  const mask = Buffer.alloc(maskStride * size);
  const image = Buffer.concat([header, xor, mask]);
  header.writeUInt32LE(xor.length + mask.length, 20);
  return image;
}

function writeIco(path, draw) {
  const sizes = [16, 32, 48];
  const images = sizes.map((size) => dib(size, draw(size)));
  const header = Buffer.alloc(6 + 16 * sizes.length);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(sizes.length, 4);
  let offset = header.length;
  images.forEach((image, index) => {
    const size = sizes[index];
    const at = 6 + index * 16;
    header[at] = size;
    header[at + 1] = size;
    header.writeUInt16LE(1, at + 4);
    header.writeUInt16LE(32, at + 6);
    header.writeUInt32LE(image.length, at + 8);
    header.writeUInt32LE(offset, at + 12);
    offset += image.length;
  });
  writeFileSync(path, Buffer.concat([header, ...images]));
}

const dir = dirname(fileURLToPath(import.meta.url));
writeIco(join(dir, 'server.ico'), server);
writeIco(join(dir, 'package.ico'), pack);
writeIco(join(dir, 'export.ico'), logExport);
