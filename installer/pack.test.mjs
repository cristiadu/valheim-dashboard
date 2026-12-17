import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { stageBepInEx, writeZip } from './pack.mjs';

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

test('stages the BepInEx files the dedicated server loads', () => {
  const dir = mkdtempSync(join(tmpdir(), 'vd-bepinex-'));
  try {
    const pack = join(dir, 'pack');
    mkdirSync(join(pack, 'BepInEx', 'core'), { recursive: true });
    writeFileSync(join(pack, 'BepInEx', 'core', 'BepInEx.dll'), 'core');
    writeFileSync(join(pack, 'winhttp.dll'), 'hook');
    writeFileSync(join(pack, 'doorstop_config.ini'), 'enabled = true\n');
    writeFileSync(join(pack, 'README.md'), 'not installed');
    const dest = join(dir, 'bepinex');
    stageBepInEx(pack, dest);
    assert.equal(readFileSync(join(dest, 'BepInEx', 'core', 'BepInEx.dll'), 'utf8'), 'core');
    assert.equal(existsSync(join(dest, 'winhttp.dll')), true);
    assert.equal(existsSync(join(dest, 'doorstop_config.ini')), true);
    assert.equal(existsSync(join(dest, 'README.md')), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
