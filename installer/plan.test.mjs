import assert from 'node:assert/strict';
import { test } from 'node:test';
import { launchFromText, packagesToUpdate, stateFromSums } from './plan.mjs';

const launchLine =
  'valheim_server -nographics -savedir "C:\\Valheim Server" -logFile "C:\\Valheim Server\\logs.txt" ' +
  '-public 1 -batchmode -name FlanServer -port 2456 -world Cotil -password secret -crossplay';

test('reads the world, save folder, log and password from the start file', () => {
  assert.deepEqual(launchFromText(launchLine), {
    world: 'Cotil',
    savedir: 'C:\\Valheim Server',
    logFile: 'C:\\Valheim Server\\logs.txt',
    password: 'secret',
  });
});

test('reads a log path wrapped in curly quotes', () => {
  const text = 'valheim_server -savedir "C:\\Valheim Server" -logFile “C:\\Valheim Server\\logs.txt” -world "Cotil"';
  assert.equal(launchFromText(text).logFile, 'C:\\Valheim Server\\logs.txt');
  assert.equal(launchFromText(text).world, 'Cotil');
});

test('updates a package whose hash changed, and one that is not installed yet', () => {
  const sums = `${'a'.repeat(64)}  dashboard.zip\n${'b'.repeat(64)}  event-log.zip\n`;
  assert.deepEqual(packagesToUpdate({ dashboard: 'a'.repeat(64), plugin: '' }, sums), ['event-log.zip']);
  assert.deepEqual(packagesToUpdate({ dashboard: 'a'.repeat(64), plugin: 'b'.repeat(64) }, sums), []);
});

test('reads installed hashes from the sums file', () => {
  const sums = `${'a'.repeat(64)}  dashboard.zip\n${'b'.repeat(64)}  event-log.zip\n`;
  assert.deepEqual(stateFromSums(sums), { dashboard: 'a'.repeat(64), plugin: 'b'.repeat(64) });
});
