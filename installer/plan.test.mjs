import assert from 'node:assert/strict';
import { test } from 'node:test';
import { launchFromText, packagesToUpdate, relocatedLaunch, stateFromSums, worldSaveNames, worldSideNames } from './plan.mjs';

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

test('points the save folder and log at the new server and leaves the world and password', () => {
  const next = relocatedLaunch(launchLine, 'D:\\Valheim Dedicated', 'D:\\Valheim Dedicated\\logs.txt');
  assert.match(next, /-savedir "D:\\Valheim Dedicated"/);
  assert.match(next, /-logFile "D:\\Valheim Dedicated\\logs.txt"/);
  assert.match(next, /-world Cotil/);
  assert.match(next, /-password secret/);
  assert.equal(next.includes('C:\\Valheim Server'), false);
});

test('selects the world folder, its save files and its backups', () => {
  const names = ['Cotil', 'Cotil.db', 'Cotil.fwl', 'Cotil_backup_auto-20261216-141900', 'Other', 'Cotilnotes'];
  assert.deepEqual(worldSaveNames(names, 'Cotil'), ['Cotil', 'Cotil.db', 'Cotil.fwl', 'Cotil_backup_auto-20261216-141900']);
});

test('selects the dashboard files named for the world', () => {
  const names = ['terrain-Cotil.txt', 'map-table-Cotil.txt', 'logs.txt', 'terrain-Other.txt'];
  assert.deepEqual(worldSideNames(names, 'Cotil'), ['terrain-Cotil.txt', 'map-table-Cotil.txt']);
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
