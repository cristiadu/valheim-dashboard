import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const setup = join(dirname(fileURLToPath(import.meta.url)), 'setup');

/**
 * The desktop asks for the icon size it is set to. A frame whose pixels are transparent
 * is drawn as nothing, so only the shortcut arrow shows.
 */
test('every shortcut icon frame has an opaque picture', () => {
  for (const name of ['setup.ico', 'server.ico', 'export.ico', 'package.ico']) {
    const bytes = readFileSync(join(setup, name));
    const count = bytes.readUInt16LE(4);
    assert.ok(count > 0, name);
    for (let image = 0; image < count; image += 1) {
      const entry = 6 + image * 16;
      const size = bytes[entry] === 0 ? 256 : bytes[entry];
      const offset = bytes.readUInt32LE(entry + 12);
      const pixels = size * size;
      let opaque = 0;
      const xor = offset + 40;
      for (let pixel = 0; pixel < pixels; pixel += 1) {
        if (bytes[xor + pixel * 4 + 3] === 255) opaque += 1;
      }
      assert.ok(opaque > pixels / 2, `${name} ${size}px has ${opaque} opaque pixels`);
    }
  }
});
