import assert from 'node:assert/strict';
import { test } from 'node:test';
import { launchFromText, packagesToUpdate, selectedWorld, shareLinkName, stateFromSums, withServerLocation, zrokEnvironmentEnabled } from './plan.mjs';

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

test('chooses the world and ignores its backups', () => {
  assert.equal(selectedWorld(['Cotil', 'Cotil_backup_auto-20261216-141900']), 'Cotil');
  assert.equal(selectedWorld(['Cotil.db', 'Cotil.fwl']), 'Cotil');
  assert.equal(selectedWorld(['Cotil', 'Other']), null);
});

test('points a dedicated server at the shared save folder and world', () => {
  const stock = 'valheim_server -nographics -batchmode -name "My server" -port 2456 -world "Dedicated" -password "secret"';
  const next = withServerLocation(stock, 'C:\\Valheim Server', 'C:\\Valheim Server\\logs.txt', 'Cotil');
  assert.match(next, /-savedir "C:\\Valheim Server"/);
  assert.match(next, /-logFile "C:\\Valheim Server\\logs.txt"/);
  assert.match(next, /-world "Cotil"/);
  assert.match(next, /-password "secret"/);
  assert.match(next, /-name "My server"/);
});

test('updates a package whose hash changed, and one that is not installed yet', () => {
  const sums = `${'a'.repeat(64)}  dashboard.zip\n${'b'.repeat(64)}  event-log.zip\n`;
  assert.deepEqual(packagesToUpdate({ dashboard: 'a'.repeat(64), plugin: '' }, sums), ['event-log.zip']);
  assert.deepEqual(packagesToUpdate({ dashboard: 'a'.repeat(64), plugin: 'b'.repeat(64) }, sums), []);
});

test('sees a zrok environment only after enable', () => {
  const waiting = 'Config:\napiEndpoint https://api-v2.zrok.io\nTo create a local environment use the zrok2 enable command.\n';
  const enabled = 'Config:\napiEndpoint https://api-v2.zrok.io\nEnvironment:\nAccount Token <<SET>>\nEnvZId <<SET>>\n';
  assert.equal(zrokEnvironmentEnabled(waiting), false);
  assert.equal(zrokEnvironmentEnabled(enabled), true);
  assert.equal(zrokEnvironmentEnabled(''), false);
});

test('keeps a zrok link name to letters, digits and dashes', () => {
  assert.equal(shareLinkName('Cotil Longhouse'), 'cotil-longhouse');
  assert.equal(shareLinkName('cotil-longhouse'), 'cotil-longhouse');
  assert.equal(shareLinkName('ab'), null);
  assert.equal(shareLinkName(''), null);
});

test('reads installed hashes from the sums file', () => {
  const sums = `${'a'.repeat(64)}  dashboard.zip\n${'b'.repeat(64)}  event-log.zip\n`;
  assert.deepEqual(stateFromSums(sums), { dashboard: 'a'.repeat(64), plugin: 'b'.repeat(64) });
});
