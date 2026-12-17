import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Longhouse colors from apps/dashboard/src/app.css. */
const bg = [23, 20, 15];
const text = [237, 227, 209];
const muted = [169, 155, 133];
const ember = [232, 135, 58];
const gold = [216, 178, 76];

function canvas(size) {
  return new Uint8Array(size * size * 4);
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
  const yStart = Math.floor(Math.min(y0, y1));
  const yEnd = Math.ceil(Math.max(y0, y1));
  const xStart = Math.floor(Math.min(x0, x1));
  const xEnd = Math.ceil(Math.max(x0, x1));
  for (let y = yStart; y <= yEnd; y += 1) {
    for (let x = xStart; x <= xEnd; x += 1) dot(px, size, x, y, rgb);
  }
}

function tri(px, size, ax, ay, bx, by, cx, cy, rgb) {
  const minX = Math.max(0, Math.floor(Math.min(ax, bx, cx)));
  const maxX = Math.min(size - 1, Math.ceil(Math.max(ax, bx, cx)));
  const minY = Math.max(0, Math.floor(Math.min(ay, by, cy)));
  const maxY = Math.min(size - 1, Math.ceil(Math.max(ay, by, cy)));
  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      const w0 = (bx - ax) * (y - ay) - (by - ay) * (x - ax);
      const w1 = (cx - bx) * (y - by) - (cy - by) * (x - bx);
      const w2 = (ax - cx) * (y - cy) - (ay - cy) * (x - cx);
      const inside = (w0 >= 0 && w1 >= 0 && w2 >= 0) || (w0 <= 0 && w1 <= 0 && w2 <= 0);
      if (inside) dot(px, size, x, y, rgb);
    }
  }
}

/** Ember diamond outline. The square behind it is the app's brown. */
function diamond(px, size) {
  const cx = (size - 1) / 2;
  const cy = (size - 1) / 2;
  const outer = size * 0.42;
  const ring = outer - Math.max(2, size * 0.04);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const outside = Math.abs(x - cx) / outer + Math.abs(y - cy) / outer;
      const hole = Math.abs(x - cx) / ring + Math.abs(y - cy) / ring;
      if (outside <= 1 && hole > 1) dot(px, size, x, y, ember);
    }
  }
}

/** Maps a 48-grid drawing into the open center of the diamond. */
function at(size, n) {
  const span = size * 0.32;
  return (size - span) / 2 + (n / 48) * span;
}

function disc(px, size, cx, cy, r, rgb) {
  const r2 = r * r;
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y += 1) {
    for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x += 1) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      if (dx * dx + dy * dy <= r2) dot(px, size, x, y, rgb);
    }
  }
}

function rotBox(px, size, cx, cy, hw, hh, angle, rgb) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const reach = Math.hypot(hw, hh) + 1;
  for (let y = Math.floor(cy - reach); y <= Math.ceil(cy + reach); y += 1) {
    for (let x = Math.floor(cx - reach); x <= Math.ceil(cx + reach); x += 1) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      const lx = dx * cos + dy * sin;
      const ly = -dx * sin + dy * cos;
      if (Math.abs(lx) <= hw && Math.abs(ly) <= hh) dot(px, size, x, y, rgb);
    }
  }
}

/** Setup: a gear, the thing you run to set the dashboard up. */
function setupMark(px, size) {
  const c = at(size, 24);
  const unit = (at(size, 48) - at(size, 0)) / 48;
  for (let i = 0; i < 4; i += 1) rotBox(px, size, c, c, unit * 4.5, unit * 18, (i * Math.PI) / 4, gold);
  disc(px, size, c, c, unit * 12, gold);
  disc(px, size, c, c, unit * 5, bg);
}

/** Start the server: a play mark. */
function serverMark(px, size) {
  const s = (n) => at(size, n);
  tri(px, size, s(14), s(6), s(14), s(42), s(40), s(24), gold);
}

/** Package the handoff: a wrapped parcel. */
function packageMark(px, size) {
  const s = (n) => at(size, n);
  fill(px, size, s(8), s(8), s(40), s(40), gold);
  fill(px, size, s(20), s(8), s(28), s(40), bg);
  fill(px, size, s(8), s(20), s(40), s(28), bg);
  fill(px, size, s(20), s(20), s(28), s(28), gold);
}

/** Export the logs: a page of log lines. */
function exportMark(px, size) {
  const s = (n) => at(size, n);
  fill(px, size, s(10), s(4), s(38), s(44), text);
  fill(px, size, s(28), s(4), s(38), s(14), gold);
  fill(px, size, s(15), s(18), s(33), s(22), muted);
  fill(px, size, s(15), s(26), s(33), s(30), muted);
  fill(px, size, s(15), s(34), s(33), s(38), muted);
}

/** Drops any of the action mark that crossed the diamond. */
function keepInside(px, size) {
  const cx = (size - 1) / 2;
  const cy = (size - 1) / 2;
  const inner = size * 0.34;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      if (Math.abs(x - cx) / inner + Math.abs(y - cy) / inner > 1) dot(px, size, x, y, bg);
    }
  }
}

function draw(mark, size) {
  const px = canvas(size);
  for (let i = 0; i < size * size; i += 1) {
    px[i * 4] = bg[0];
    px[i * 4 + 1] = bg[1];
    px[i * 4 + 2] = bg[2];
    px[i * 4 + 3] = 255;
  }
  mark(px, size);
  keepInside(px, size);
  diamond(px, size);
  return px;
}

function downsample(src, srcSize, dstSize) {
  const block = srcSize / dstSize;
  const out = new Uint8Array(dstSize * dstSize * 4);
  for (let y = 0; y < dstSize; y += 1) {
    for (let x = 0; x < dstSize; x += 1) {
      let red = 0;
      let green = 0;
      let blue = 0;
      let alpha = 0;
      const count = block * block;
      for (let by = 0; by < block; by += 1) {
        for (let bx = 0; bx < block; bx += 1) {
          const i = ((y * block + by) * srcSize + (x * block + bx)) * 4;
          const a = src[i + 3] / 255;
          red += src[i] * a;
          green += src[i + 1] * a;
          blue += src[i + 2] * a;
          alpha += a;
        }
      }
      const o = (y * dstSize + x) * 4;
      const cover = alpha / count;
      out[o] = cover ? Math.round(red / alpha) : 0;
      out[o + 1] = cover ? Math.round(green / alpha) : 0;
      out[o + 2] = cover ? Math.round(blue / alpha) : 0;
      out[o + 3] = Math.round(cover * 255);
    }
  }
  return out;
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
  const maskStride = Math.ceil(size / 32) * 4;
  const mask = Buffer.alloc(maskStride * size);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const src = ((size - 1 - y) * size + x) * 4;
      const dst = y * stride + x * 4;
      xor[dst] = rgba[src + 2];
      xor[dst + 1] = rgba[src + 1];
      xor[dst + 2] = rgba[src];
      xor[dst + 3] = rgba[src + 3];
      if (rgba[src + 3] < 128) {
        const bit = y * maskStride + (x >> 3);
        mask[bit] |= 0x80 >> (x & 7);
      }
    }
  }
  header.writeUInt32LE(xor.length + mask.length, 20);
  return Buffer.concat([header, xor, mask]);
}

function writeIco(path, mark) {
  const master = draw(mark, 1024);
  const sizes = [256, 128, 64, 48, 32, 16];
  const images = sizes.map((size) => dib(size, downsample(master, 1024, size)));
  const header = Buffer.alloc(6 + 16 * sizes.length);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(sizes.length, 4);
  let offset = header.length;
  images.forEach((image, index) => {
    const size = sizes[index];
    const at = 6 + index * 16;
    header[at] = size >= 256 ? 0 : size;
    header[at + 1] = size >= 256 ? 0 : size;
    header.writeUInt16LE(1, at + 4);
    header.writeUInt16LE(32, at + 6);
    header.writeUInt32LE(image.length, at + 8);
    header.writeUInt32LE(offset, at + 12);
    offset += image.length;
  });
  writeFileSync(path, Buffer.concat([header, ...images]));
}

const dir = dirname(fileURLToPath(import.meta.url));
writeIco(join(dir, 'setup.ico'), setupMark);
writeIco(join(dir, 'server.ico'), serverMark);
writeIco(join(dir, 'package.ico'), packageMark);
writeIco(join(dir, 'export.ico'), exportMark);
