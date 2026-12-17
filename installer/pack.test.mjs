import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { writeZip } from './pack.mjs';

test('writes a zip whose files are visible in Windows Explorer', () => {
  const dir = mkdtempSync(join(tmpdir(), 'vd-zip-'));
  try {
    writeFileSync(join(dir, 'install.cmd'), '@echo off\r\n');
    const zip = join(dir, 'setup.zip');
    writeZip(dir, zip);
    const bytes = readFileSync(zip);
    const at = bytes.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
    assert.ok(at >= 0);
    assert.equal(bytes.readUInt16LE(at + 4) & 0xff00, 0);
    assert.equal(bytes.readUInt32LE(at + 38) & 0xff, 0x20);
    const nameLen = bytes.readUInt16LE(at + 28);
    assert.equal(bytes.subarray(at + 46, at + 46 + nameLen).toString('utf8'), 'install.cmd');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
